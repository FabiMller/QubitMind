import type { Card, CardBlock } from '../types/models';

/** Reiner Text eines Blocks – für Suche, Listen und Duplikat-Erkennung */
export function blockPlainText(block: CardBlock): string {
  switch (block.type) {
    case 'text':
      return block.content;
    case 'image':
      return [block.alt, block.caption].filter(Boolean).join(' ');
    case 'plot':
      return block.config.functions.map((f) => f.label ? `${f.label}: ${f.expression}` : f.expression).join(', ');
    case 'break':
      return '';
  }
}

export function sidePlainText(blocks: CardBlock[]): string {
  return blocks.map(blockPlainText).filter(Boolean).join(' · ');
}

export function cardPlainText(card: Card): string {
  return `${sidePlainText(card.front_blocks)} ${sidePlainText(card.back_blocks)} ${card.tags.join(' ')}`;
}

/** Erste Textzeile der Vorderseite (ohne Markdown-Präfixe) */
export function cardTitle(card: Card): string {
  const text = sidePlainText(card.front_blocks).trim();
  if (text) return text.split('\n')[0].replace(/^#+\s*/, '');
  if (card.front_blocks.some((b) => b.type === 'image')) return 'Bildkarte';
  if (card.front_blocks.some((b) => b.type === 'plot')) return 'Plot-Karte';
  return 'Leere Karte';
}

export function sideKinds(blocks: CardBlock[]): Set<CardBlock['type']> {
  return new Set(blocks.map((b) => b.type));
}
