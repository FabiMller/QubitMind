import { useEffect, useRef } from 'react';
import type { TextBlock } from '../../types/models';
import { MathTextRenderer } from '../study/MathTextRenderer';
import { inputClass } from '../ui/Field';
import { cn } from '../../utils/cn';

export function TextBlockEditor({
  block,
  onChange,
  autoFocus,
  placeholder,
}: {
  block: TextBlock;
  onChange: (b: TextBlock) => void;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Auto-Höhe
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(360, Math.max(64, el.scrollHeight + 2))}px`;
  }, [block.content]);

  const hasMathOrMarkup = /[$*`#_]|^\s*[-\d]/m.test(block.content);

  return (
    <div>
      <textarea
        ref={ref}
        autoFocus={autoFocus}
        value={block.content}
        onChange={(e) => onChange({ ...block, content: e.target.value })}
        placeholder={placeholder ?? 'Text, **Markdown** oder $\\LaTeX$ …'}
        spellCheck
        className={cn(inputClass, 'resize-none py-2 font-mono text-[0.8125rem] leading-relaxed')}
      />
      {block.content.trim() && hasMathOrMarkup && (
        <div className="mt-2 rounded-md border border-dashed border-line px-3 py-2.5">
          <div className="mb-1 text-[0.6562rem] font-medium uppercase tracking-[0.08em] text-muted">Vorschau</div>
          <MathTextRenderer text={block.content} className="text-[0.9375rem]" />
        </div>
      )}
    </div>
  );
}
