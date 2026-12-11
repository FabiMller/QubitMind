import { useMemo, type ReactNode } from 'react';
import { Check, Flag, Plus } from 'lucide-react';
import type { TimeBlock, Todo } from '../../types/models';
import { todoStore } from '../../services/timebox/todos';
import { dayKey } from '../../utils/date';
import { cn } from '../../utils/cn';
import { EntityIcon } from '../icons/EntityIcon';
import { useNow, type Range } from './TimeGrid';
import { SNAP_MIN, fmtDuration, fmtTime, freeSlots, layoutDay, minutesOf, plannedMinutes } from './timeboxUtils';
import { isOverdue } from './todoUtils';

/** Freie Zeit wird nur in diesem Tagesfenster gesucht (Minuten) */
const AWAKE_FROM = 8 * 60;
const AWAKE_TO = 22 * 60;
/** Kürzere Lücken werden nicht als „frei“ angezeigt */
const MIN_FREE = 30;
/** Klick auf eine Lücke legt ein Fenster dieser Länge an (bzw. kürzer, wenn die Lücke kürzer ist) */
const PLAN_LEN = 60;

/**
 * Tagesansicht (ab Tablet-Breite): Übersicht neben dem Raster.
 * Verplante Zeit, Zeitfenster des Tages (laufendes markiert), freie Lücken zum Anklicken und Deadlines.
 */
export function DayOverview({
  day,
  blocks,
  todos,
  onOpenBlock,
  onSelectRange,
  onOpenTodo,
  className,
}: {
  day: Date;
  blocks: TimeBlock[];
  todos: Todo[];
  onOpenBlock: (b: TimeBlock) => void;
  onSelectRange: (r: Range) => void;
  onOpenTodo: (t: Todo) => void;
  className?: string;
}) {
  const now = useNow();
  const key = dayKey(day);
  const todayKey = dayKey(now);
  const isToday = key === todayKey;
  const isPast = key < todayKey;
  const nowMin = isToday ? minutesOf(now) : isPast ? Infinity : -1;

  const placed = useMemo(() => layoutDay(blocks, day), [blocks, day]);
  const planned = useMemo(() => plannedMinutes(blocks, day), [blocks, day]);
  // Heute: freie Zeit erst ab jetzt (auf die nächste Viertelstunde aufgerundet); vergangene Tage: keine
  const free = useMemo(() => {
    if (isPast) return [];
    const from = isToday ? Math.max(AWAKE_FROM, Math.ceil(minutesOf(now) / SNAP_MIN) * SNAP_MIN) : AWAKE_FROM;
    return freeSlots(blocks, day, from, AWAKE_TO, MIN_FREE);
  }, [blocks, day, isPast, isToday, now]);
  const freeTotal = free.reduce((sum, [s, e]) => sum + e - s, 0);
  const deadlines = useMemo(
    () =>
      todos
        .filter((t) => !t.done && t.due_date === key)
        .sort((a, b) => (a.due_time ?? '').localeCompare(b.due_time ?? '')),
    [todos, key],
  );
  const awake = AWAKE_TO - AWAKE_FROM;

  return (
    <aside className={cn('flex min-h-0 flex-col overflow-y-auto scrollbar-thin rounded-2xl border border-line bg-card', className)}>
      {/* Kennzahlen + Balken: verplant im Verhältnis zum Tag (8–22 Uhr) */}
      <div className="border-b border-line px-4 py-3.5">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Verplant" value={fmtDuration(planned)} />
          <Stat label={isPast ? 'Zeitfenster' : isToday ? 'Noch frei' : 'Frei'} value={isPast ? String(placed.length) : fmtDuration(freeTotal)} />
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.min(100, (planned / awake) * 100)}%` }} />
        </div>
      </div>

      <Section title="Zeitfenster" count={placed.length}>
        {placed.length === 0 ? (
          <Empty>Noch keine Zeitfenster.</Empty>
        ) : (
          placed.map(({ block, startMin, endMin }) => {
            const running = nowMin >= startMin && nowMin < endMin;
            const done = nowMin >= endMin;
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => onOpenBlock(block)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-ink/[0.05]',
                  running && 'bg-accent/10 hover:bg-accent/15',
                  done && 'opacity-50',
                )}
              >
                <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: block.color }} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <EntityIcon icon={block.icon} fallback="task" size={13} className="shrink-0" />
                    <span className="truncate text-[0.8125rem] font-medium text-ink">{block.title}</span>
                  </span>
                  <span className="text-[0.6875rem] tabular-nums text-muted">
                    {fmtTime(startMin)} – {fmtTime(endMin)}
                  </span>
                </span>
                {running && (
                  <span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-accent-ink">
                    läuft
                  </span>
                )}
              </button>
            );
          })
        )}
      </Section>

      {!isPast && (
        <Section title="Freie Zeit" count={free.length}>
          {free.length === 0 ? (
            <Empty>Zwischen 8 und 22 Uhr ist alles verplant.</Empty>
          ) : (
            free.map(([s, e]) => (
              <button
                key={s}
                type="button"
                onClick={() => onSelectRange({ day, startMin: s, endMin: Math.min(e, s + PLAN_LEN) })}
                className="group flex w-full items-center gap-2.5 rounded-lg border border-dashed border-line px-2.5 py-1.5 text-left transition-colors hover:border-accent-fg/60 hover:bg-accent/[0.06]"
                title="Zeitfenster in dieser Lücke anlegen"
              >
                <span className="min-w-0 flex-1 text-[0.8125rem] tabular-nums text-ink">
                  {fmtTime(s)} – {fmtTime(e)}
                  <span className="ml-1.5 text-[0.75rem] text-muted">{fmtDuration(e - s)}</span>
                </span>
                <Plus size={15} className="shrink-0 text-muted group-hover:text-accent-fg" />
              </button>
            ))
          )}
        </Section>
      )}

      {deadlines.length > 0 && (
        <Section title="Deadlines" count={deadlines.length}>
          {deadlines.map((t) => {
            const overdue = isOverdue(t);
            return (
              <div key={t.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-ink/[0.05]">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={false}
                  aria-label={`„${t.title}“ als erledigt markieren`}
                  onClick={() => void todoStore.update(t.id, { done: true })}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-muted/60 text-transparent transition-colors hover:border-accent-fg hover:text-accent-fg"
                >
                  <Check size={9} strokeWidth={3} />
                </button>
                <button type="button" onClick={() => onOpenTodo(t)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[0.8125rem] text-ink">{t.title}</span>
                  <span className={cn('flex items-center gap-1 text-[0.6875rem] tabular-nums', overdue ? 'text-danger' : 'text-muted')}>
                    <Flag size={10} /> {t.due_time ?? 'ganztägig'}
                  </span>
                </button>
              </div>
            );
          })}
        </Section>
      )}
    </aside>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted">{label}</p>
      <p className="text-[1.25rem] font-semibold tabular-nums tracking-[-0.02em] text-ink">{value}</p>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="border-b border-line px-2 py-3 last:border-b-0">
      <h3 className="mb-1.5 flex items-baseline justify-between px-2 text-[0.75rem] font-semibold text-muted">
        {title}
        {count > 0 && <span className="tabular-nums text-muted/70">{count}</span>}
      </h3>
      <div className="space-y-1">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-2 py-1 text-[0.8125rem] text-muted/80">{children}</p>;
}
