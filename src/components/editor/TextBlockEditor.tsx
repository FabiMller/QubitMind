import { useEffect, useRef, type KeyboardEvent } from 'react';
import { IndentDecrease, IndentIncrease } from 'lucide-react';
import { continueList, indentLines, outdentLines, type TextEdit } from '../../utils/textEditing';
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

  const hasMathOrMarkup = /[$*`#_]|^\s*[-\d]|^\s|[<>!=-][=>]|<-/m.test(block.content);

  /** Änderung übernehmen – über insertText, damit Rückgängig (⌘Z) weiter funktioniert */
  const apply = (edit: TextEdit | null) => {
    const el = ref.current;
    if (!el || !edit) return false;
    el.focus();
    el.setSelectionRange(edit.from, edit.to);
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, edit.insert);
    } catch {
      ok = false;
    }
    const next = block.content.slice(0, edit.from) + edit.insert + block.content.slice(edit.to);
    if (!ok || el.value !== next) {
      el.value = next;
      onChange({ ...block, content: next });
      // Nach dem Neu-Rendern Auswahl wiederherstellen
      requestAnimationFrame(() => {
        if (el.value === next) el.setSelectionRange(edit.selStart, edit.selEnd);
      });
    }
    el.setSelectionRange(edit.selStart, edit.selEnd);
    return true;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
    const { selectionStart: s, selectionEnd: en, value } = e.currentTarget;
    if (e.key === 'Enter' && !e.shiftKey) {
      if (apply(continueList(value, s, en))) e.preventDefault();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      apply(e.shiftKey ? outdentLines(value, s, en) : indentLines(value, s, en));
    }
  };

  const indentButton = (dir: 'in' | 'out') => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: en, value } = el;
    // Buttons rücken immer ganze Zeilen ein (auch mitten im Text)
    const lineStart = value.lastIndexOf('\n', s - 1) + 1;
    apply(dir === 'in' ? indentLines(value, s === en ? lineStart : s, s === en ? lineStart : en) : outdentLines(value, s, en));

  };

  return (
    <div className="relative">
      <textarea
        ref={ref}
        autoFocus={autoFocus}
        value={block.content}
        onChange={(e) => onChange({ ...block, content: e.target.value })}
        onKeyDown={onKeyDown}
        placeholder={placeholder ?? 'Text, **Markdown** oder $\\LaTeX$ …'}
        spellCheck
        className={cn(inputClass, 'resize-none py-2 pr-16 font-mono text-[0.8125rem] leading-relaxed [tab-size:4]')}
      />
      {/* Einrücken ohne Tab-Taste (Handy); am Rechner: Tab / Shift+Tab */}
      <div className="absolute right-1.5 top-1.5 flex gap-0.5">
        {(['out', 'in'] as const).map((dir) => (
          <button
            key={dir}
            type="button"
            tabIndex={-1}
            // Fokus im Textfeld lassen, damit die Auswahl erhalten bleibt
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => indentButton(dir)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
            aria-label={dir === 'in' ? 'Einrücken (Tab)' : 'Ausrücken (Shift+Tab)'}
            title={dir === 'in' ? 'Einrücken (Tab)' : 'Ausrücken (Shift+Tab)'}
          >
            {dir === 'in' ? <IndentIncrease size={15} /> : <IndentDecrease size={15} />}
          </button>
        ))}
      </div>
      {block.content.trim() && hasMathOrMarkup && (
        <div className="mt-2 rounded-md border border-dashed border-line px-3 py-2.5">
          <div className="mb-1 text-[0.6562rem] font-medium uppercase tracking-[0.08em] text-muted">Vorschau</div>
          <MathTextRenderer text={block.content} className="text-[0.9375rem]" />
        </div>
      )}
    </div>
  );
}
