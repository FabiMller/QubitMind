import { useRef, useState, type FormEvent } from 'react';
import { CalendarClock, Plus, X } from 'lucide-react';
import type { NewTodoInput } from '../../types/models';
import { Button } from '../ui/Button';
import { Input } from '../ui/Field';
import { todoStore } from '../../services/timebox/todos';
import { addDays, dayKey } from '../../utils/date';
import { cn } from '../../utils/cn';
import { dueLabel, parseQuickAdd } from './todoUtils';

/**
 * Neue Aufgabe anlegen: Titel (mit #tags) + „Planen“ für Deadline-Datum und -Uhrzeit.
 * Wird auf der Todo-Seite und in der Todo-Leiste der TimeBox verwendet, damit beide gleich funktionieren.
 */
export function TodoQuickAdd({
  compact = false,
  autoFocus,
  defaults,
  className,
}: {
  /** Schmale Variante für die TimeBox-Leiste */
  compact?: boolean;
  autoFocus?: boolean;
  /** Ergänzt Werte, wenn nicht geplant wurde (z. B. aktiver Filter/Tag auf der Todo-Seite) */
  defaults?: (planned: boolean) => Partial<NewTodoInput>;
  className?: string;
}) {
  const [title, setTitle] = useState('');
  const [planning, setPlanning] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const openPlan = () => {
    if (!planning) {
      // Vorschlag: heute, nächste volle Stunde
      const now = new Date();
      if (!date) setDate(dayKey(now));
      if (!time && now.getHours() < 23) setTime(`${String(now.getHours() + 1).padStart(2, '0')}:00`);
    }
    setPlanning((p) => !p);
  };

  const clearPlan = () => {
    setDate('');
    setTime('');
    setPlanning(false);
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const parsed = parseQuickAdd(title);
    const planned = !!date;
    const extra = defaults?.(planned) ?? {};
    void todoStore.create({
      ...extra,
      ...parsed,
      tags: [...(extra.tags ?? []), ...parsed.tags],
      ...(planned ? { due_date: date, due_time: time || null } : {}),
    });
    setTitle('');
    clearPlan();
    inputRef.current?.focus();
  };

  const label = date
    ? dueLabel({ due_date: date, due_time: time || null } as Parameters<typeof dueLabel>[0])
    : null;
  const today = new Date();

  return (
    <form onSubmit={add} className={className}>
      <div className={cn('flex gap-2', compact && 'gap-1')}>
        {compact ? (
          <input
            ref={inputRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Neue Aufgabe … (#tag)"
            aria-label="Neue Aufgabe"
            autoFocus={autoFocus}
            className="h-8 min-w-0 flex-1 bg-transparent px-1 text-[0.8125rem] text-ink outline-none placeholder:text-muted/70"
          />
        ) : (
          <Input
            ref={inputRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Neue Aufgabe … (#tag möglich)"
            aria-label="Neue Aufgabe"
            className="h-10 flex-1"
            autoFocus={autoFocus}
          />
        )}
        {compact ? (
          <button
            type="submit"
            disabled={!title.trim()}
            aria-label="Hinzufügen"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-ink/[0.05] hover:text-ink disabled:opacity-40"
          >
            <Plus size={16} />
          </button>
        ) : (
          <Button type="submit" variant="primary" className="h-10" disabled={!title.trim()} aria-label="Hinzufügen">
            <Plus size={16} /> <span className="hidden sm:inline">Hinzufügen</span>
          </Button>
        )}
      </div>

      {/* Planen: Deadline direkt beim Anlegen setzen */}
      <div className={cn('mt-2 flex flex-wrap items-center gap-1.5', compact && 'mt-1')}>
        <button
          type="button"
          onClick={openPlan}
          aria-expanded={planning}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border font-medium transition-colors',
            compact ? 'h-6 px-2 text-[0.6875rem]' : 'h-7 px-3 text-[0.75rem]',
            date ? 'border-accent-fg/60 bg-accent/20 text-ink' : 'border-line text-muted hover:text-ink',
          )}
        >
          <CalendarClock size={compact ? 12 : 13} />
          {label ?? 'Planen'}
        </button>
        {date && (
          <button
            type="button"
            onClick={clearPlan}
            aria-label="Planung entfernen"
            title="Planung entfernen"
            className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:text-danger"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {planning && (
        <div className={cn('mt-2 rounded-xl border border-line bg-card p-2.5', compact && 'p-2')}>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {[
              { label: 'Heute', value: dayKey(today) },
              { label: 'Morgen', value: dayKey(addDays(today, 1)) },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => setDate(q.value)}
                aria-pressed={date === q.value}
                className={cn(
                  'h-6 rounded-full border px-2.5 text-[0.6875rem] font-medium transition-colors',
                  date === q.value ? 'border-accent-fg/60 bg-accent/20 text-ink' : 'border-line text-muted hover:text-ink',
                )}
              >
                {q.label}
              </button>
            ))}
            {time && (
              <button
                type="button"
                onClick={() => setTime('')}
                className="h-6 rounded-full px-2 text-[0.6875rem] text-muted hover:text-ink"
              >
                Ohne Uhrzeit
              </button>
            )}
          </div>
          <div className={cn('grid gap-2', compact ? 'grid-cols-1' : 'grid-cols-[1.4fr_1fr]')}>
            <Input type="date" aria-label="Deadline-Datum" value={date} onChange={(e) => setDate(e.target.value)} />
            <Input
              type="time"
              aria-label="Deadline-Uhrzeit"
              step={15 * 60}
              value={time}
              disabled={!date}
              onChange={(e) => setTime(e.target.value)}
              className={cn(!date && 'opacity-50')}
            />
          </div>
        </div>
      )}
    </form>
  );
}
