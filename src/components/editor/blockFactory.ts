import type { CardBlock, PlotBlock, TextBlock } from '../../types/models';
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

export function isBlockEmpty(b: CardBlock): boolean {
  if (b.type === 'text') return !b.content.trim();
  if (b.type === 'plot') return b.config.functions.every((f) => !f.expression.trim());
  return false;
}
