import type { CardBlock } from '../../types/models';
import { cn } from '../../utils/cn';
import { FunctionPlotter } from './FunctionPlotter';
import { ImageBlockRenderer } from './ImageBlockRenderer';
import { MathTextRenderer } from './MathTextRenderer';

export function BlockRenderer({ block, compact, plotHeight }: { block: CardBlock; compact?: boolean; plotHeight?: number }) {
  switch (block.type) {
    case 'text':
      return <MathTextRenderer text={block.content} />;
    case 'image':
      return <ImageBlockRenderer block={block} />;
    case 'plot':
      return <FunctionPlotter config={block.config} height={plotHeight ?? (compact ? 220 : 320)} />;
    case 'break':
      // Außerhalb der Slide-Ansicht (Listen, Vorschau) als dezente Trennlinie
      return <hr className="border-dashed border-ink/15" />;
  }
}

export function CardSideRenderer({
  blocks,
  className,
  compact,
  plotHeight,
}: {
  blocks: CardBlock[];
  className?: string;
  compact?: boolean;
  plotHeight?: number;
}) {
  if (blocks.length === 0) return <p className="text-[0.8125rem] italic text-muted">Leer</p>;
  return (
    <div className={cn(compact ? 'space-y-2.5' : 'space-y-4', className)}>
      {blocks.map((b) => (
        <BlockRenderer key={b.id} block={b} compact={compact} plotHeight={plotHeight} />
      ))}
    </div>
  );
}
