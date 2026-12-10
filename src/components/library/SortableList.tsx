import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { GripVertical } from 'lucide-react';
import { cn } from '../../utils/cn';

/** Abstand zum Fensterrand (px), ab dem beim Ziehen automatisch gescrollt wird – unten inkl. Tab-Leiste */
const EDGE_TOP = 90;
const EDGE_BOTTOM = 130;

interface Drag {
  id: string;
  /** Abstand Zeiger ↔ Oberkante der Zeile beim Greifen */
  grab: number;
  pointerY: number;
  from: number;
}

/**
 * Vertikale Liste, sortierbar per Drag & Drop über einen Griff (Maus, Touch, Stift)
 * und per Tastatur (Griff fokussieren, ↑/↓). Die gezogene Zeile folgt dem Zeiger,
 * die anderen weichen animiert aus; am Fensterrand wird automatisch gescrollt.
 */
export function SortableList<T extends { id: string }>({
  items,
  enabled,
  onMove,
  renderItem,
  className,
}: {
  items: T[];
  /** false: keine Griffe (z. B. bei aktivem Filter) */
  enabled: boolean;
  /** Element `id` soll an Index `toIndex` (bezogen auf `items`) */
  onMove: (id: string, toIndex: number) => void;
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [order, setOrder] = useState<string[] | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const before = useRef<Map<string, number> | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const orderRef = useRef<string[] | null>(null);
  const scrollTimer = useRef(0);
  const listRef = useRef<HTMLUListElement>(null);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  /** Fenster-Listener während des Ziehens (Zeiger-Capture geht verloren, wenn React die Zeile im DOM verschiebt) */
  const detach = useRef<(() => void) | null>(null);

  /** Oberkante einer Zeile im Layout – ohne laufende Verschiebe-Animationen (offsetTop ignoriert transform) */
  const layoutTop = (el: HTMLElement) => (listRef.current?.getBoundingClientRect().top ?? 0) + el.offsetTop;

  const byId = new Map(items.map((i) => [i.id, i]));
  const shown = (order ?? items.map((i) => i.id)).flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));

  /** Gezogene Zeile an den Zeiger setzen */
  const place = () => {
    const d = dragRef.current;
    const el = d && rows.current.get(d.id);
    if (!d || !el) return;
    el.style.transition = 'none';
    el.style.transform = `translateY(${d.pointerY - d.grab - layoutTop(el)}px)`;
  };

  /** Zielindex aus der Zeigerposition; bei Änderung neu anordnen (andere Zeilen per FLIP animiert) */
  const update = () => {
    const d = dragRef.current;
    const ids = orderRef.current;
    if (!d || !ids) return;
    const others = ids.filter((id) => id !== d.id);
    let index = 0;
    for (const id of others) {
      const el = rows.current.get(id);
      if (el && d.pointerY > layoutTop(el) + el.offsetHeight / 2) index++;
    }
    if (ids.indexOf(d.id) !== index) {
      before.current = new Map(others.map((id) => [id, rows.current.get(id)?.getBoundingClientRect().top ?? 0]));
      const next = [...others.slice(0, index), d.id, ...others.slice(index)];
      orderRef.current = next;
      setOrder(next);
    } else place();
  };

  // Nach dem Umordnen: gezogene Zeile nachführen, andere von alter zu neuer Position gleiten lassen
  useLayoutEffect(() => {
    place();
    const prev = before.current;
    before.current = null;
    if (!prev) return;
    for (const [id, top] of prev) {
      const el = rows.current.get(id);
      if (!el) continue;
      const delta = top - el.getBoundingClientRect().top;
      if (!delta) continue;
      el.style.transition = 'none';
      el.style.transform = `translateY(${delta}px)`;
      requestAnimationFrame(() => {
        el.style.transition = 'transform 180ms cubic-bezier(0.2,0.7,0.2,1)';
        el.style.transform = '';
      });
    }
  }, [order]);

  const autoScroll = () => {
    cancelAnimationFrame(scrollTimer.current);
    const tick = () => {
      const d = dragRef.current;
      if (!d) return;
      const speed =
        d.pointerY < EDGE_TOP ? -Math.ceil((EDGE_TOP - d.pointerY) / 6) : d.pointerY > window.innerHeight - EDGE_BOTTOM ? Math.ceil((d.pointerY - (window.innerHeight - EDGE_BOTTOM)) / 6) : 0;
      if (speed) {
        window.scrollBy(0, speed);
        update();
      }
      scrollTimer.current = requestAnimationFrame(tick);
    };
    scrollTimer.current = requestAnimationFrame(tick);
  };

  const finish = (commit: boolean) => {
    detach.current?.();
    detach.current = null;
    const d = dragRef.current;
    const ids = orderRef.current;
    cancelAnimationFrame(scrollTimer.current);
    if (d) {
      const el = rows.current.get(d.id);
      if (el) {
        el.style.transform = '';
        el.style.transition = '';
      }
    }
    dragRef.current = null;
    orderRef.current = null;
    setDrag(null);
    setOrder(null);
    if (commit && d && ids) {
      const to = ids.indexOf(d.id);
      if (to !== d.from) onMoveRef.current(d.id, to);
    }
  };
  useEffect(
    () => () => {
      cancelAnimationFrame(scrollTimer.current);
      detach.current?.();
    },
    [],
  );

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (e.button !== 0) return;
    const el = rows.current.get(id);
    if (!el) return;
    e.preventDefault();
    const ids = items.map((i) => i.id);
    const d = { id, grab: e.clientY - el.getBoundingClientRect().top, pointerY: e.clientY, from: ids.indexOf(id) };
    dragRef.current = d;
    orderRef.current = ids;
    setDrag(d);
    setOrder(ids);
    autoScroll();

    const pid = e.pointerId;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pid || !dragRef.current) return;
      ev.preventDefault();
      dragRef.current.pointerY = ev.clientY;
      update();
    };
    const up = (ev: PointerEvent) => ev.pointerId === pid && finish(true);
    const cancel = (ev: PointerEvent) => ev.pointerId === pid && finish(false);
    const key = (ev: globalThis.KeyboardEvent) => ev.key === 'Escape' && finish(false);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key);
    detach.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key);
    };
  };

  const onKeyDown = (e: KeyboardEvent, index: number, id: string) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const to = index + (e.key === 'ArrowUp' ? -1 : 1);
    if (to >= 0 && to < items.length) onMove(id, to);
  };

  return (
    <ul ref={listRef} className={cn('relative space-y-2.5', drag && 'select-none', className)}>
      {shown.map((item, index) => (
        <li
          key={item.id}
          ref={(el) => {
            if (el) rows.current.set(item.id, el);
            else rows.current.delete(item.id);
          }}
          className={cn('relative flex items-stretch gap-1', drag?.id === item.id && 'z-10 [&>*:last-child]:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)]')}
        >
          {enabled && (
            <button
              type="button"
              aria-label="Ziehen, um die Reihenfolge zu ändern (↑/↓)"
              title="Ziehen zum Sortieren"
              onPointerDown={(e) => onPointerDown(e, item.id)}
              onKeyDown={(e) => onKeyDown(e, index, item.id)}
              className={cn(
                '-ml-1.5 flex w-6 shrink-0 touch-none items-center justify-center rounded-lg text-muted/60 transition-colors hover:bg-ink/[0.05] hover:text-ink sm:-ml-2 sm:w-7',
                drag?.id === item.id ? 'cursor-grabbing text-ink' : 'cursor-grab',
              )}
            >
              <GripVertical size={16} />
            </button>
          )}
          <div className="min-w-0 flex-1">{renderItem(item, index)}</div>
        </li>
      ))}
    </ul>
  );
}
