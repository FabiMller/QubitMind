import type { ImageBlock } from '../../types/models';
import { ImageBlockRenderer } from '../study/ImageBlockRenderer';
import { Input } from '../ui/Field';

export function ImageBlockEditor({ block, onChange }: { block: ImageBlock; onChange: (b: ImageBlock) => void }) {
  return (
    <div className="space-y-2">
      <ImageBlockRenderer block={block} />
      <div className="grid grid-cols-2 gap-2">
        <Input
          value={block.caption ?? ''}
          onChange={(e) => onChange({ ...block, caption: e.target.value || undefined })}
          placeholder="Bildunterschrift (optional)"
        />
        <Input
          value={block.alt ?? ''}
          onChange={(e) => onChange({ ...block, alt: e.target.value || undefined })}
          placeholder="Alt-Text (für Suche)"
        />
      </div>
    </div>
  );
}
