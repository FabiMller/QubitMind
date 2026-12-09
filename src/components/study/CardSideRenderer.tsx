import type { CardBlock } from '../../types/models';
import { cn } from '../../utils/cn';
import { FunctionPlotter } from './FunctionPlotter';
import { ImageBlockRenderer } from './ImageBlockRenderer';
import { MathTextRenderer } from './MathTextRenderer';

export function BlockRenderer({ block, compact }: { block: CardBlock; compact?: boolean }) {
  switch (block.type) {
    case 'text':
      return <MathTextRenderer text={block.content} />;
    case 'image':
      return <ImageBlockRenderer block={block} />;
    case 'plot':
      return <FunctionPlotter config={block.config} height={compact ? 220 : 320} />;
  }
}

export function CardSideRenderer({ blocks, className, compact }: { blocks: CardBlock[]; className?: string; compact?: boolean }) {
  if (blocks.length === 0) return <p className="text-[0.8125rem] italic text-muted">Leer</p>;
  return (
    <div className={cn('space-y-4', className)}>
      {blocks.map((b) => (
        <BlockRenderer key={b.id} block={b} compact={compact} />
      ))}
    </div>
  );
}
