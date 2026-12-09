import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowUp, ChartSpline, ImagePlus, SeparatorHorizontal, Trash2, Type } from 'lucide-react';
import type { CardBlock } from '../../types/models';
import { cn } from '../../utils/cn';
import { Button } from '../ui/Button';
import { TextBlockEditor } from './TextBlockEditor';
import { ImageBlockEditor } from './ImageBlockEditor';
import { PlotBlockEditor } from './PlotBlockEditor';
import { newBreakBlock, newPlotBlock, newTextBlock } from './blockFactory';

const typeLabel: Record<CardBlock['type'], string> = {
  text: 'Text / LaTeX',
  image: 'Bild',
  plot: 'Funktions-Plot',
  break: 'Seitenumbruch',
};

interface Props {
  label: string;
  otherSideLabel: string;
  blocks: CardBlock[];
  onChange: (blocks: CardBlock[]) => void;
  onMoveToOtherSide: (block: CardBlock) => void;
  onImageFiles: (files: File[]) => void;
  onActivate: () => void;
  active: boolean;
  busy: boolean;
  autoFocusFirst?: boolean;
}

export function SideEditor({
  label,
  otherSideLabel,
  blocks,
  onChange,
  onMoveToOtherSide,
  onImageFiles,
  onActivate,
  active,
  busy,
  autoFocusFirst,
}: Props) {
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const update = (idx: number, b: CardBlock) => onChange(blocks.map((x, i) => (i === idx ? b : x)));
  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[idx], next[j]] = [next[j], next[idx]];
    onChange(next);
  };

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

  return (
    <section
      onFocusCapture={onActivate}
      onMouseDown={onActivate}
      onDragEnter={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        dragDepth.current++;
        setDragOver(true);
      }}
      onDragOver={(e) => {
        if (hasFiles(e)) e.preventDefault();
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragDepth.current = 0;
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
        if (files.length) onImageFiles(files);
      }}
      className={cn(
        'relative flex min-h-[16.25rem] min-w-0 flex-col rounded-2xl border bg-app/60 p-3.5 transition-colors',
        active ? 'border-ink/20' : 'border-line',
        dragOver && 'border-accent-fg bg-accent/15',
      )}
    >
      <header className="mb-3 flex items-center justify-between px-1">
        <h3 className="text-[0.8125rem] font-semibold text-ink/80">{label}</h3>
        {busy && <span className="text-[0.7188rem] text-muted">Bild wird komprimiert …</span>}
      </header>

      <div className="flex-1 space-y-3">
        {blocks.map((b, idx) => (
          <div key={b.id} className="group rounded-xl border border-line bg-card p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[0.6875rem] font-medium text-muted">{typeLabel[b.type]}</span>
              <div className="flex items-center gap-0.5 text-muted opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                <IconBtn label="Nach oben" onClick={() => move(idx, -1)} disabled={idx === 0}>
                  <ArrowUp size={13} />
                </IconBtn>
                <IconBtn label="Nach unten" onClick={() => move(idx, 1)} disabled={idx === blocks.length - 1}>
                  <ArrowDown size={13} />
                </IconBtn>
                <IconBtn label={`Auf ${otherSideLabel} verschieben`} onClick={() => onMoveToOtherSide(b)}>
                  <ArrowLeftRight size={13} />
                </IconBtn>
                <IconBtn label="Block entfernen" onClick={() => onChange(blocks.filter((_, i) => i !== idx))} danger>
                  <Trash2 size={13} />
                </IconBtn>
              </div>
            </div>
            {b.type === 'text' && (
              <TextBlockEditor block={b} onChange={(nb) => update(idx, nb)} autoFocus={autoFocusFirst && idx === 0} />
            )}
            {b.type === 'image' && <ImageBlockEditor block={b} onChange={(nb) => update(idx, nb)} />}
            {b.type === 'plot' && <PlotBlockEditor block={b} onChange={(nb) => update(idx, nb)} />}
            {b.type === 'break' && (
              <p className="flex items-center gap-2 text-[0.75rem] text-muted">
                <span className="h-px flex-1 border-t border-dashed border-ink/25" />
                Danach geht es auf der nächsten Slide weiter
                <span className="h-px flex-1 border-t border-dashed border-ink/25" />
              </p>
            )}
          </div>
        ))}

        {blocks.length === 0 && (
          <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-line text-center text-[0.7812rem] text-muted">
            Block hinzufügen, Bild hierher ziehen
            <br />
            oder Screenshot einfügen
          </div>
        )}
      </div>

      <footer className="mt-3 flex flex-wrap items-center gap-1">
        <Button size="sm" variant="ghost" onClick={() => onChange([...blocks, newTextBlock()])}>
          <Type size={13} /> Text
        </Button>
        <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
          <ImagePlus size={13} /> Bild
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onChange([...blocks, newPlotBlock()])}>
          <ChartSpline size={13} /> Plot
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange([...blocks, newBreakBlock()])}
          disabled={blocks.length === 0 || blocks[blocks.length - 1].type === 'break'}
          title="Seitenumbruch: Inhalt danach erscheint auf der nächsten Slide"
        >
          <SeparatorHorizontal size={13} /> Umbruch
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) onImageFiles(files);
            e.target.value = '';
          }}
        />
      </footer>

      {dragOver && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg text-[0.8125rem] font-medium text-accent-fg">
          Bild ablegen
        </div>
      )}
    </section>
  );
}

function IconBtn({
  children,
  label,
  onClick,
  disabled,
  danger,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn('rounded p-1 hover:bg-ink/[0.05] disabled:opacity-30', danger ? 'hover:text-danger' : 'hover:text-ink')}
    >
      {children}
    </button>
  );
}
