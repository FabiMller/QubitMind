import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  /** Zweite, gedämpfte Zeile unter dem Label */
  hint?: string;
  /** Markiert den aktuell gewählten Eintrag (Häkchen) */
  active?: boolean;
}

/** Abstand Auslöser ↔ Menü und Mindestabstand zum Fensterrand (px) */
const GAP = 6;
const EDGE = 8;
/** Verzögerung, bevor das Menü nach Verlassen mit der Maus zuklappt (ms) */
const HOVER_CLOSE_DELAY = 250;

/**
 * Dropdown-Menü.
 * - Wird per Portal in <body> gerendert → liegt immer über allen anderen Elementen
 *   (Kacheln mit transform/overflow können es nicht mehr verdecken).
 * - Schließt bei Klick außerhalb, Esc, Scrollen/Resize und – bei Maus-Bedienung –
 *   automatisch, sobald der Zeiger Auslöser und Menü verlassen hat.
 */
export function Menu({
  trigger,
  items,
  align = 'right',
  className,
  panelClassName,
}: {
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean }) => ReactNode;
  items: MenuItem[];
  align?: 'left' | 'right';
  className?: string;
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({ position: 'fixed', visibility: 'hidden' });
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number>();

  const cancelClose = useCallback(() => window.clearTimeout(closeTimer.current), []);
  const close = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    setOpen(false);
  }, []);

  /** Nur bei echter Maus – auf Touch-Geräten gibt es kein „Hover verlassen“ */
  const scheduleClose = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY);
  };

  // Position relativ zum Auslöser berechnen (fixed, Viewport-Koordinaten)
  useLayoutEffect(() => {
    if (!open) {
      setStyle({ position: 'fixed', visibility: 'hidden' });
      return;
    }
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const a = anchor.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = align === 'right' ? a.right - p.width : a.left;
    left = Math.min(Math.max(EDGE, left), vw - p.width - EDGE);

    // Unten kein Platz → nach oben aufklappen
    let top = a.bottom + GAP;
    if (top + p.height > vh - EDGE && a.top - GAP - p.height >= EDGE) top = a.top - GAP - p.height;

    setStyle({ position: 'fixed', top, left });
  }, [open, align, items.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      const t = e.target as Node;
      if (anchorRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onScroll = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open, close]);

  useEffect(() => cancelClose, [cancelClose]);

  return (
    <div ref={anchorRef} className={cn('relative', className)} onPointerEnter={cancelClose} onPointerLeave={scheduleClose}>
      {trigger({
        onClick: () => {
          cancelClose();
          setOpen((o) => !o);
        },
        'aria-expanded': open,
      })}
      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            style={style}
            onPointerEnter={cancelClose}
            onPointerLeave={scheduleClose}
            className={cn(
              'z-[1000] min-w-[11.875rem] animate-fade-in rounded-xl border border-line bg-card p-1 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.25)]',
              panelClassName,
            )}
          >
            {items.map((it) => (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  close();
                  it.onSelect();
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[0.8438rem] hover:bg-ink/[0.05]',
                  it.danger ? 'text-danger' : 'text-ink',
                )}
              >
                <span className={cn('[&>svg]:h-[15px] [&>svg]:w-[15px]', it.active ? 'text-accent-fg' : 'text-muted')}>{it.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block', it.active && 'font-medium')}>{it.label}</span>
                  {it.hint && <span className="block text-[0.75rem] text-muted">{it.hint}</span>}
                </span>
                {it.active && <Check size={15} className="shrink-0 text-accent-fg" />}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
