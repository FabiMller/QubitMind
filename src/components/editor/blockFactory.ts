import type { BreakBlock, CardBlock, PlotBlock, TextBlock } from '../../types/models';
import { blockId } from '../../utils/id';
import { PLOT_COLORS } from '../../utils/plotColors';

export function newTextBlock(content = ''): TextBlock {
  return { id: blockId(), type: 'text', content };
}

export function newPlotBlock(): PlotBlock {
  return {
    id: blockId(),
    type: 'plot',
    config: {
      functions: [{ expression: 'f(x) = x^2 - 4', color: PLOT_COLORS[0].light }],
      xDomain: [-5, 5],
      yDomain: [-6, 8],
      showGrid: true,
      showDerivatives: false,
    },
  };
}

export function newBreakBlock(): BreakBlock {
  return { id: blockId(), type: 'break' };
}

/** Leere Blöcke entfernen; Seitenumbrüche am Anfang/Ende und doppelte Umbrüche fallen weg */
export function cleanBlocks(blocks: CardBlock[]): CardBlock[] {
  const out: CardBlock[] = [];
  for (const b of blocks) {
    if (isBlockEmpty(b)) continue;
    if (b.type === 'break' && (out.length === 0 || out[out.length - 1].type === 'break')) continue;
    out.push(b);
  }
  while (out.length && out[out.length - 1].type === 'break') out.pop();
  return out;
}

export function isBlockEmpty(b: CardBlock): boolean {
  if (b.type === 'text') return !b.content.trim();
  if (b.type === 'plot') return b.config.functions.every((f) => !f.expression.trim());
  return false;
}
