/**
 * Mehrere Decks in einem Text (Ordner-Export / -Import).
 *
 * Eine Zeile, die nur aus einer Deck-Überschrift besteht, beginnt ein neues Deck:
 *
 *   === Deck: Zellbiologie ===
 *   Frage # Antwort ## …
 *
 *   === Deck: Chemie / Säuren ===      ← Unterordner „Chemie“, darin Deck „Säuren“
 *
 * - Alles bis zur nächsten Überschrift gehört zu diesem Deck (Trennzeichen wie beim normalen Import).
 * - `/` trennt Unterordner vom Deck-Namen; ein `/` im Namen selbst wird als `\/` geschrieben.
 * - Gleiche Überschrift mehrmals → Karten landen im selben Deck.
 * - Überschriften innerhalb von Code (```…```) zählen nicht.
 */
import type { Card, ImportPreset } from '../types/models';
import { codeRanges } from './codeRanges';
import { normalizeForCompare, parseBulkText, type ParseError, type ParseResult } from './bulkParser';
import { exportCards, type ExportResult } from './cardExport';

const HEADER_RE = /^[ \t]*===[ \t]*Deck[ \t]*:[ \t]*(.*?)[ \t]*===[ \t]*$/i;

interface HeaderLine {
  /** 1-basierte Zeilennummer */
  line: number;
  start: number;
  /** Index direkt nach der Zeile (inkl. Zeilenumbruch) */
  end: number;
  raw: string;
}

function headerLines(text: string): HeaderLine[] {
  const code = codeRanges(text);
  const out: HeaderLine[] = [];
  let start = 0;
  let line = 1;
  while (start <= text.length) {
    const nl = text.indexOf('\n', start);
    const stop = nl < 0 ? text.length : nl;
    const content = text.slice(start, stop);
    const m = HEADER_RE.exec(content);
    if (m && !code.some(([a, b]) => start >= a && start < b)) out.push({ line, start, end: nl < 0 ? stop : nl + 1, raw: m[1] });
    if (nl < 0) break;
    start = nl + 1;
    line++;
  }
  return out;
}

/** Enthält der Text Deck-Überschriften? */
export function hasDeckHeaders(source: string): boolean {
  return headerLines(source.replace(/\r\n?/g, '\n')).length > 0;
}

/** „Ordner / Deck“ → ['Ordner', 'Deck'] (`\/` bleibt ein Schrägstrich im Namen) */
export function parseDeckPath(raw: string): string[] | null {
  const parts = raw
    .split(/(?<!\\)\//)
    .map((p) => p.replace(/\\\//g, '/').replace(/\s+/g, ' ').trim());
  return parts.length && parts.every(Boolean) ? parts : null;
}

export function formatDeckHeader(path: string[]): string {
  return `=== Deck: ${path.map((p) => p.replace(/\//g, '\\/').replace(/\s+/g, ' ').trim()).join(' / ')} ===`;
}

/** Schlüssel zum Zusammenführen/Abgleichen (Groß-/Kleinschreibung egal) */
export const deckPathKey = (path: string[]) => path.map((p) => p.toLocaleLowerCase('de')).join('\u0000');

export interface BundleDeck {
  key: string;
  /** Unterordner … / Deck-Name */
  path: string[];
  /** Zeile der (ersten) Überschrift */
  line: number;
  result: ParseResult;
}

export interface DeckBundle {
  decks: BundleDeck[];
  /** Fehler außerhalb der Decks (Text vor der ersten Überschrift, ungültige Überschrift) */
  errors: ParseError[];
  /** Karten, die insgesamt importiert würden */
  importable: number;
}

/**
 * Text mit Deck-Überschriften zerlegen – null, wenn keine vorkommen (dann normaler Import).
 * `existingFronts(key)` liefert die Vorderseiten eines bereits vorhandenen Decks (für Duplikate).
 */
export function parseDeckBundle(
  source: string,
  preset: ImportPreset,
  existingFronts: (key: string) => Set<string> | undefined = () => undefined,
): DeckBundle | null {
  const text = source.replace(/\r\n?/g, '\n');
  const headers = headerLines(text);
  if (!headers.length) return null;

  const errors: ParseError[] = [];
  const before = text.slice(0, headers[0].start);
  if (before.trim()) {
    const lead = (before.match(/^\s*/)?.[0].match(/\n/g) ?? []).length;
    errors.push({ index: 0, line: 1 + lead, raw: before.trim(), reason: 'Steht vor der ersten Deck-Überschrift und gehört zu keinem Deck' });
  }

  const decks = new Map<string, BundleDeck>();
  /** Vorderseiten je Deck, damit doppelte Karten über mehrere Abschnitte erkannt werden */
  const fronts = new Map<string, Set<string>>();
  headers.forEach((h, i) => {
    const path = parseDeckPath(h.raw);
    if (!path) {
      errors.push({ index: 0, line: h.line, raw: text.slice(h.start, h.end).trim(), reason: 'Deck-Überschrift ohne gültigen Namen' });
      return;
    }
    const body = text.slice(h.end, i + 1 < headers.length ? headers[i + 1].start : text.length);
    const key = deckPathKey(path);
    const known = fronts.get(key) ?? new Set(existingFronts(key) ?? []);
    fronts.set(key, known);
    const r = parseBulkText(body, preset, known);
    const shift = h.line; // Zeile 1 des Abschnitts = Zeile nach der Überschrift
    const prev = decks.get(key);
    const offset = prev ? Math.max(0, ...prev.result.cards.map((c) => c.index), ...prev.result.errors.map((e) => e.index)) : 0;
    const cards = r.cards.map((c) => ({ ...c, line: c.line + shift, index: c.index + offset }));
    const errs = r.errors.map((e) => ({ ...e, line: e.line + shift, index: e.index + offset }));
    for (const c of r.cards) known.add(normalizeForCompare(c.front));
    if (prev) {
      prev.result.cards.push(...cards);
      prev.result.errors.push(...errs);
      prev.result.importable += r.importable;
    } else decks.set(key, { key, path, line: h.line, result: { cards, errors: errs, importable: r.importable } });
  });

  const list = [...decks.values()];
  return { decks: list, errors, importable: list.reduce((n, d) => n + d.result.importable, 0) };
}

export interface BundleEntry {
  path: string[];
  cards: Card[];
}

/** Mehrere Decks als ein Text: je Deck die Überschrift, darunter die Karten */
export function exportDeckBundle(entries: BundleEntry[], preset: ImportPreset, images: Map<string, string> | null): ExportResult {
  const parts: string[] = [];
  const warnings: string[] = [];
  let cards = 0;
  let imgs = 0;
  for (const e of entries) {
    const r = exportCards(e.cards, preset, images);
    parts.push(r.text ? `${formatDeckHeader(e.path)}\n${r.text}` : formatDeckHeader(e.path));
    cards += r.cards;
    imgs += r.images;
    const name = e.path.join(' / ');
    for (const w of r.warnings) warnings.push(`„${name}“: ${w}`);
    // Eine Zeile im Karteninhalt, die wie eine Überschrift aussieht, würde beim Import ein neues Deck beginnen
    if (r.text && hasDeckHeaders(r.text)) warnings.push(`„${name}“: Eine Karte enthält eine Zeile im Format „=== Deck: … ===“ – beim Import beginnt dort ein neues Deck.`);
  }
  return { text: parts.join('\n\n'), cards, images: imgs, warnings };
}
