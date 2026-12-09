import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Search, Smile, Shapes, Trash2 } from 'lucide-react';
import type { IconValue } from '../../types/models';
import { EMOJIS, EMOJI_CATEGORIES } from './emojiData';
import { ICONS } from './iconData';
import { EntityIcon, type IconFallback } from './EntityIcon';
import { cn } from '../../utils/cn';

type Tab = 'emoji' | 'icon';

/**
 * Notion-ähnliche Symbolauswahl: Emoji oder (graues) Icon.
 * - `inline`: Auswahlfeld klappt im Layout auf (für Dialoge/Bottom-Sheets)
 * - sonst: schwebendes Popover unter dem Auslöser
 */
export function IconPicker({
  value,
  onChange,
  fallback,
  inline = false,
  size = 'md',
  className,
  triggerClassName,
  beside,
}: {
  value: IconValue | null | undefined;
  onChange: (v: IconValue | null) => void;
  fallback: IconFallback;
  inline?: boolean;
  size?: 'md' | 'lg';
  className?: string;
  triggerClassName?: string;
  /** Inhalt rechts neben dem Auslöser (z. B. Namensfeld); das Auswahlfeld klappt darunter über die volle Breite auf */
  beside?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Popover: Klick außerhalb / Esc schließt
  useEffect(() => {
    if (!open || inline) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, inline]);

  const pick = (v: IconValue | null) => {
    onChange(v);
    setOpen(false);
  };

  const box = size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-11 w-11 rounded-xl';
  const iconSize = size === 'lg' ? 28 : 22;

  return (
    <div ref={ref} className={cn('relative', className)}>
      <div className="flex items-end gap-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Symbol ändern"
        aria-label="Symbol ändern"
        className={cn(
          'flex shrink-0 items-center justify-center bg-ink/[0.06] text-ink/70 transition-colors hover:bg-ink/[0.1] aria-expanded:ring-2 aria-expanded:ring-accent/60',
          box,
          triggerClassName,
        )}
      >
        <EntityIcon icon={value} fallback={fallback} size={iconSize} />
      </button>
      {beside && <div className="min-w-0 flex-1">{beside}</div>}
      </div>

      {open && (
        <PickerPanel
          value={value}
          onPick={pick}
          className={
            inline
              ? 'mt-3 w-full'
              : 'absolute left-0 top-full z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] animate-fade-in shadow-[0_16px_40px_-12px_rgba(0,0,0,0.5)]'
          }
        />
      )}
    </div>
  );
}

function PickerPanel({
  value,
  onPick,
  className,
}: {
  value: IconValue | null | undefined;
  onPick: (v: IconValue | null) => void;
  className?: string;
}) {
  const [tab, setTab] = useState<Tab>(value?.type === 'icon' ? 'icon' : 'emoji');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const emojiGroups = useMemo(() => {
    const list = q ? EMOJIS.filter((e) => e.keywords.includes(q) || e.emoji === q) : EMOJIS;
    if (q) return [{ category: 'Treffer', items: list }];
    return EMOJI_CATEGORIES.map((c) => ({ category: c, items: list.filter((e) => e.category === c) }));
  }, [q]);

  const icons = useMemo(
    () => (q ? ICONS.filter((i) => i.keywords.includes(q) || i.name.toLowerCase().includes(q)) : ICONS),
    [q],
  );

  return (
    <div className={cn('rounded-2xl border border-line bg-card p-2', className)}>
      <div className="flex items-center gap-1 px-1">
        <TabButton active={tab === 'emoji'} onClick={() => setTab('emoji')}>
          <Smile size={14} /> Emoji
        </TabButton>
        <TabButton active={tab === 'icon'} onClick={() => setTab('icon')}>
          <Shapes size={14} /> Icons
        </TabButton>
        {value && (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] text-muted hover:bg-ink/[0.05] hover:text-danger"
          >
            <Trash2 size={13} /> Entfernen
          </button>
        )}
      </div>

      <div className="relative mx-1 mt-2">
        <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tab === 'emoji' ? 'Emoji suchen …' : 'Icon suchen …'}
          className="h-9 w-full rounded-lg border border-line bg-app pl-8 pr-3 text-[0.875rem] outline-none focus:border-accent-fg/60"
        />
      </div>

      <div className="mt-2 max-h-[16rem] overflow-y-auto px-1 pb-1 scrollbar-thin">
        {tab === 'emoji' ? (
          emojiGroups.every((g) => g.items.length === 0) ? (
            <Empty />
          ) : (
            emojiGroups.map(
              (g) =>
                g.items.length > 0 && (
                  <div key={g.category}>
                    <div className="px-1 pb-1 pt-2 text-[0.75rem] font-medium text-muted">{g.category}</div>
                    <div className="grid grid-cols-8 gap-0.5">
                      {g.items.map((e) => (
                        <button
                          key={e.emoji}
                          type="button"
                          title={e.keywords.split(' ')[0]}
                          onClick={() => onPick({ type: 'emoji', value: e.emoji })}
                          className={cn(
                            'flex aspect-square items-center justify-center rounded-lg text-[1.35rem] leading-none transition-colors hover:bg-ink/[0.08]',
                            value?.type === 'emoji' && value.value === e.emoji && 'bg-accent/30',
                          )}
                        >
                          {e.emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                ),
            )
          )
        ) : icons.length === 0 ? (
          <Empty />
        ) : (
          <div className="grid grid-cols-8 gap-0.5 pt-1">
            {icons.map(({ name, Icon, keywords }) => (
              <button
                key={name}
                type="button"
                title={keywords.split(' ')[0]}
                onClick={() => onPick({ type: 'icon', name })}
                className={cn(
                  'flex aspect-square items-center justify-center rounded-lg text-ink/70 transition-colors hover:bg-ink/[0.08] hover:text-ink',
                  value?.type === 'icon' && value.name === name && 'bg-accent/30 text-ink',
                )}
              >
                <Icon size={19} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-colors',
        active ? 'bg-ink/[0.08] text-ink' : 'text-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

function Empty() {
  return <p className="py-8 text-center text-[0.8125rem] text-muted">Nichts gefunden</p>;
}
