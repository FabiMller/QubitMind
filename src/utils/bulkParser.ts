/**
 * Knowt-Style Bulk-Parser: zerlegt Freitext anhand konfigurierbarer Trennzeichen
 * in Karten. Wirft niemals – fehlerhafte Einträge landen in `errors`.
 * Trennzeichen innerhalb von LaTeX ($...$ / $$...$$) werden ignoriert.
 */
import type { CardBlock, CardSeparatorPreset, ImportPreset, TermSeparatorPreset } from '../types/models';
import { codeRanges, protectedRanges, textToBlocks } from './cardSyntax';

export const TERM_SEPARATORS: Record<Exclude<TermSeparatorPreset, 'custom'>, { label: string; value: string; display: string }> = {
  tab: { label: 'Tab', value: '\t', display: '\\t' },
  semicolon: { label: 'Semikolon', value: ';', display: ';' },
};

export const CARD_SEPARATORS: Record<Exclude<CardSeparatorPreset, 'custom'>, { label: string; display: string }> = {
  newline: { label: 'Neue Zeile', display: '\\n' },
  'double-newline': { label: 'Leerzeile', display: '\\n\\n' },
};

/** Gespeicherte Trennzeichen (Meta-Key) – v2: neue Standard-Trennzeichen (# / ##); gilt auch für den Export */
export const IMPORT_PRESET_KEY = 'import_preset_v2';

/** Standard: eigene Trennzeichen – # zwischen Begriff und Definition, ## zwischen Karten */
export const DEFAULT_IMPORT_PRESET: ImportPreset = {
  termSeparator: 'custom',
  customTermSeparator: '#',
  cardSeparator: 'custom',
  customCardSeparator: '##',
  swapSides: false,
  trimWhitespace: true,
  skipDuplicates: true,
};

export interface ParsedCard {
  /** Laufende Nummer des Eintrags (1-basiert) */
  index: number;
  /** Zeilennummer im Quelltext, an der der Eintrag beginnt (1-basiert) */
  line: number;
  front: string;
  back: string;
  /** Seiten als Blöcke (Text, [plot: …], --- Seitenumbruch) – siehe cardSyntax.ts */
  frontBlocks: CardBlock[];
  backBlocks: CardBlock[];
  duplicate: boolean;
}

export interface ParseError {
  index: number;
  line: number;
  raw: string;
  reason: string;
}

export interface ParseResult {
  cards: ParsedCard[];
  errors: ParseError[];
  /** Anzahl Karten, die tatsächlich importiert würden */
  importable: number;
}

/** Ersetzt Escape-Sequenzen (\t, \n) in benutzerdefinierten Trennzeichen */
export function unescapeSeparator(raw: string): string {
  return raw.replace(/\\t/g, '\t').replace(/\\n/g, '\n');
}

export function resolveTermSeparator(preset: ImportPreset): string {
  if (preset.termSeparator === 'custom') return unescapeSeparator(preset.customTermSeparator);
  return TERM_SEPARATORS[preset.termSeparator].value;
}

interface Chunk {
  text: string;
  line: number;
}

function lineAt(source: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < source.length; i++) if (source.charCodeAt(i) === 10) line++;
  return line;
}

export function splitCards(source: string, preset: ImportPreset): Chunk[] {
  const text = source.replace(/\r\n?/g, '\n');
  let pattern: RegExp;
  if (preset.cardSeparator === 'newline') pattern = /\n/g;
  else if (preset.cardSeparator === 'double-newline') pattern = /\n[ \t]*\n+/g;
  else {
    const sep = unescapeSeparator(preset.customCardSeparator);
    if (!sep) return [{ text, line: 1 }];
    pattern = new RegExp(escapeRegExp(sep), 'g');
  }

  const chunks: Chunk[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  // Trenner innerhalb von Code (z. B. mehrzeilige Codeblöcke) zählen nicht
  const code = codeRanges(text);
  while ((m = pattern.exec(text)) !== null) {
    const at = m.index;
    if (code.some(([a, b]) => at >= a && at < b)) {
      if (m[0].length === 0) pattern.lastIndex++;
      continue;
    }
    chunks.push({ text: text.slice(last, m.index), line: lineAt(text, last) });
    last = m.index + m[0].length;
    if (m[0].length === 0) pattern.lastIndex++;
  }
  chunks.push({ text: text.slice(last), line: lineAt(text, last) });

  // Bei benutzerdefinierten Trennern führende Zeilenumbrüche nicht als Zeile zählen
  return chunks
    .map((c) => {
      const leading = c.text.match(/^\s*/)?.[0] ?? '';
      const extraLines = (leading.match(/\n/g) ?? []).length;
      return { text: c.text, line: c.line + extraLines };
    })
    .filter((c) => c.text.trim().length > 0);
}

/** Findet das erste Vorkommen von `sep`, das nicht innerhalb von $...$, [plot: …] oder eingebetteten Bildern liegt */
export function indexOfOutsideMath(text: string, sep: string): number {
  if (!sep) return -1;
  const plots = protectedRanges(text);
  let inMath = false;
  let i = 0;
  while (i < text.length) {
    const plot = !inMath && plots.find(([a]) => a === i);
    if (plot) {
      i = plot[1];
      continue;
    }
    const ch = text[i];
    if (ch === '\\' && text[i + 1] === '$') {
      i += 2;
      continue;
    }
    if (ch === '$') {
      // $$ wird wie ein einzelner Umschalter behandelt
      if (text[i + 1] === '$') i++;
      inMath = !inMath;
      i++;
      continue;
    }
    if (!inMath && text.startsWith(sep, i)) return i;
    i++;
  }
  // Fallback: unbalancierte $ → normale Suche
  return inMath ? text.indexOf(sep) : -1;
}

export function normalizeForCompare(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function parseBulkText(
  source: string,
  preset: ImportPreset,
  existingFronts: Set<string> = new Set(),
): ParseResult {
  const sep = resolveTermSeparator(preset);
  const chunks = splitCards(source, preset);
  const cards: ParsedCard[] = [];
  const errors: ParseError[] = [];
  const seen = new Set<string>();

  chunks.forEach((chunk, i) => {
    const index = i + 1;
    const raw = chunk.text;
    if (!sep) {
      errors.push({ index, line: chunk.line, raw, reason: 'Kein Trennzeichen definiert' });
      return;
    }
    const at = indexOfOutsideMath(raw, sep);
    if (at < 0) {
      errors.push({ index, line: chunk.line, raw, reason: 'Trennzeichen nicht gefunden' });
      return;
    }
    let front = raw.slice(0, at);
    let back = raw.slice(at + sep.length);
    if (preset.trimWhitespace) {
      front = front.trim();
      back = back.trim();
    }
    if (preset.swapSides) [front, back] = [back, front];

    if (!front.trim()) {
      errors.push({ index, line: chunk.line, raw, reason: 'Vorderseite ist leer' });
      return;
    }
    if (!back.trim()) {
      errors.push({ index, line: chunk.line, raw, reason: 'Rückseite ist leer' });
      return;
    }

    const f = textToBlocks(front);
    const b = textToBlocks(back);
    const syntaxError = f.errors[0] ?? b.errors[0];
    if (syntaxError) {
      errors.push({ index, line: chunk.line, raw, reason: syntaxError });
      return;
    }

    const key = normalizeForCompare(front);
    const duplicate = existingFronts.has(key) || seen.has(key);
    seen.add(key);
    cards.push({ index, line: chunk.line, front, back, frontBlocks: f.blocks, backBlocks: b.blocks, duplicate });
  });

  const importable = cards.filter((c) => !(preset.skipDuplicates && c.duplicate)).length;
  return { cards, errors, importable };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Gespeicherte Einstellungen auf gültige Optionen zurückführen */
export function sanitizePreset(p: Partial<ImportPreset> | null): ImportPreset {
  const merged = { ...DEFAULT_IMPORT_PRESET, ...p };
  const termOk = merged.termSeparator === 'custom' || merged.termSeparator in TERM_SEPARATORS;
  const cardOk = merged.cardSeparator === 'custom' || merged.cardSeparator in CARD_SEPARATORS;
  return {
    ...merged,
    termSeparator: termOk ? merged.termSeparator : 'custom',
    customTermSeparator: termOk ? merged.customTermSeparator : DEFAULT_IMPORT_PRESET.customTermSeparator,
    cardSeparator: cardOk ? merged.cardSeparator : 'custom',
  };
}

/** Beispieltext passend zu den gewählten Trennzeichen */
const EXAMPLE_PAIRS: Array<[string, string]> = [
    ['ubiquitous', 'allgegenwärtig'],
    ['to procrastinate', 'aufschieben, prokrastinieren'],
    ['Ableitung von $\\sin x$', '$\\cos x$'],
    ['Eulersche Identität', '$e^{i\\pi} + 1 = 0$'],
];

export function buildExample(preset: ImportPreset, pairs: Array<[string, string]> = EXAMPLE_PAIRS): string {
  const term = resolveTermSeparator(preset) || '#';
  const card =
    preset.cardSeparator === 'newline'
      ? '\n'
      : preset.cardSeparator === 'double-newline'
        ? '\n\n'
        : `${unescapeSeparator(preset.customCardSeparator) || '##'}\n`;
  return pairs.map(([a, b]) => `${a}${term}${b}`).join(card);
}
