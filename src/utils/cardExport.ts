/**
 * Export von Karten in die Import-Syntax (Gegenstück zu bulkParser + cardSyntax):
 * Text bleibt Text, Plots → [plot: …], Seitenumbrüche → ---, Bilder → ![alt](data:…) oder weggelassen.
 * Was sich mit den gewählten Trennzeichen nicht verlustfrei darstellen lässt, landet in `warnings`.
 */
import type { Card, CardBlock, ImportPreset } from '../types/models';
import type { IMediaStorage } from '../services/media/IMediaStorage';
import { indexOfOutsideMath, resolveTermSeparator, unescapeSeparator } from './bulkParser';
import { codeRanges, plotToSyntax } from './cardSyntax';

/** Wendet `fn` nur auf Text außerhalb von Code an – Code bleibt unverändert. */
function outsideCode(text: string, fn: (part: string) => string): string {
  let out = '';
  let last = 0;
  for (const [a, b] of codeRanges(text)) {
    out += fn(text.slice(last, a)) + text.slice(a, b);
    last = b;
  }
  return out + fn(text.slice(last));
}

const hasOutsideCode = (text: string, needle: string) => {
  let hit = false;
  outsideCode(text, (part) => {
    if (part.includes(needle)) hit = true;
    return part;
  });
  return hit;
};

export interface ExportResult {
  text: string;
  cards: number;
  images: number;
  warnings: string[];
}

/** Data-URLs aller Bilder der Karten laden (media_id → data:…) */
export async function loadImageData(cards: Card[], media: IMediaStorage): Promise<Map<string, string>> {
  const ids = new Set(cards.flatMap((c) => [...c.front_blocks, ...c.back_blocks]).flatMap((b) => (b.type === 'image' ? [b.media_id] : [])));
  const out = new Map<string, string>();
  for (const id of ids) {
    const blob = await media.get(id).catch(() => null);
    if (!blob || !blob.size) continue;
    out.set(
      id,
      await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      }),
    );
  }
  return out;
}

export function exportCards(cards: Card[], preset: ImportPreset, images: Map<string, string> | null): ExportResult {
  const term = resolveTermSeparator(preset) || '#';
  const cardSep =
    preset.cardSeparator === 'newline' ? '\n' : preset.cardSeparator === 'double-newline' ? '\n\n' : unescapeSeparator(preset.customCardSeparator) || '##';
  const singleLine = cardSep === '\n';
  const noBlankLines = cardSep === '\n\n';
  const termJoin = singleLine || term === '\t' ? term : `\n${term}\n`;
  const cardJoin = singleLine ? '\n' : noBlankLines ? '\n\n' : `\n${cardSep}\n`;

  let flattened = 0;
  let droppedBreaks = 0;
  let missingImages = 0;
  let omittedImages = 0;
  let embedded = 0;
  const frontWithTerm: number[] = [];
  const withCardSep: number[] = [];

  const side = (blocks: CardBlock[]): string => {
    const parts: string[] = [];
    for (const b of blocks) {
      if (b.type === 'text') parts.push(b.content.trim());
      else if (b.type === 'plot') parts.push(plotToSyntax(b.config));
      else if (b.type === 'break') parts.push('---');
      else if (b.type === 'image') {
        const data = images?.get(b.media_id);
        if (data) {
          parts.push(`![${(b.alt ?? b.caption ?? '').replace(/[[\]\n]/g, ' ').trim()}](${data})`);
          embedded++;
        } else if (images) missingImages++;
        else omittedImages++;
      }
    }
    // Umbrüche am Rand oder doppelt (z. B. nach weggelassenem Bild) entfernen
    const kept: string[] = [];
    for (const part of parts.filter(Boolean)) if (part !== '---' || (kept.length && kept[kept.length - 1] !== '---')) kept.push(part);
    while (kept[kept.length - 1] === '---') kept.pop();
    let out = kept.join('\n');
    if (singleLine) {
      // Eine Karte = eine Zeile: Umbrüche und Slides lassen sich nicht darstellen
      // Codeblöcke dürfen mehrzeilig bleiben: Trenner im Code zählen beim Import nicht
      if (hasOutsideCode(`\n${out}\n`, '\n---\n')) droppedBreaks++;
      const flat = outsideCode(out, (part) => part.replace(/(^|\n)---(?=\n|$)/g, '\n').replace(/\s*\n\s*/g, ' ')).trim();
      if (flat !== out) flattened++;
      out = flat;
    } else if (noBlankLines) {
      const tight = outsideCode(out, (part) => part.replace(/\n[ \t]*\n+/g, '\n'));
      if (tight !== out) flattened++;
      out = tight;
    }
    return out;
  };

  const lines = cards.map((c, i) => {
    const front = side(c.front_blocks);
    const back = side(c.back_blocks);
    if (indexOfOutsideMath(front, term) >= 0) frontWithTerm.push(i + 1);
    if (!singleLine && !noBlankLines && (hasOutsideCode(front, cardSep) || hasOutsideCode(back, cardSep))) withCardSep.push(i + 1);
    return `${front}${termJoin}${back}`;
  });

  const list = (n: number[]) => (n.length > 6 ? `${n.slice(0, 6).join(', ')} …` : n.join(', '));
  const warnings: string[] = [];
  if (frontWithTerm.length)
    warnings.push(`Karte ${list(frontWithTerm)}: Die Vorderseite enthält das Trennzeichen „${term === '\t' ? 'Tab' : term}“ – beim Import wird dort falsch getrennt. Wähle ein anderes Trennzeichen.`);
  if (withCardSep.length) warnings.push(`Karte ${list(withCardSep)}: Der Inhalt enthält das Karten-Trennzeichen „${cardSep}“. Wähle ein anderes Trennzeichen.`);
  if (flattened)
    warnings.push(
      singleLine
        ? `${flattened} ${flattened === 1 ? 'Kartenseite hatte' : 'Kartenseiten hatten'} Zeilenumbrüche – mit „Neue Zeile“ als Karten-Trennzeichen wurden sie zu einer Zeile zusammengezogen.`
        : `${flattened} ${flattened === 1 ? 'Kartenseite hatte' : 'Kartenseiten hatten'} Leerzeilen – mit „Leerzeile“ als Karten-Trennzeichen wurden sie entfernt.`,
    );
  if (droppedBreaks) warnings.push(`${droppedBreaks} ${droppedBreaks === 1 ? 'Seitenumbruch (Slide) geht' : 'Seitenumbrüche (Slides) gehen'} mit „Neue Zeile“ als Karten-Trennzeichen verloren.`);
  if (omittedImages) warnings.push(`${omittedImages} ${omittedImages === 1 ? 'Bild wurde' : 'Bilder wurden'} weggelassen.`);
  if (missingImages) warnings.push(`${missingImages} ${missingImages === 1 ? 'Bild konnte' : 'Bilder konnten'} nicht geladen werden und ${missingImages === 1 ? 'fehlt' : 'fehlen'} im Export.`);

  return { text: lines.join(cardJoin), cards: cards.length, images: embedded, warnings };
}

/** Eingebettete Bilder (media_id = data:…) aus dem Import als Dateien speichern */
export async function resolveEmbeddedImages(blocks: CardBlock[], media: IMediaStorage): Promise<CardBlock[]> {
  const out: CardBlock[] = [];
  for (const b of blocks) {
    if (b.type === 'image' && b.media_id.startsWith('data:')) {
      try {
        const blob = await (await fetch(b.media_id)).blob();
        out.push({ ...b, media_id: await media.put(blob) });
      } catch {
        // Defekte Bilddaten: Block weglassen statt den ganzen Import abzubrechen
      }
    } else out.push(b);
  }
  return out;
}
