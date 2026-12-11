import { CalendarClock, X } from 'lucide-react';
import { cn } from '../../utils/cn';
import { Input } from '../ui/Field';
import { deadlineTone, formatDeadlineDate, relativeDeadline, type EffectiveDeadline } from '../../utils/deadline';

const TONE = {
  overdue: 'text-danger',
  soon: 'text-orange-400',
  normal: 'text-muted',
  past: 'text-muted/70',
} as const;

/**
 * Deadline-Abzeichen: „in 5 Tagen“, unter 3 Tagen orange, überfällig rot.
 * Geerbte (vom Überordner) etwas blasser, Herkunft im Tooltip.
 */
export function DeadlineBadge({
  deadline,
  className,
  long,
  iconOnly,
}: {
  deadline: EffectiveDeadline | null | undefined;
  className?: string;
  /** Mit Datum und Herkunft („Deadline 20.12. · in 5 Tagen · von Biologie“) */
  long?: boolean;
  /** Nur Symbol (z. B. Seitenleiste) */
  iconOnly?: boolean;
}) {
  if (!deadline) return null;
  const tone = deadlineTone(deadline.date);
  const date = formatDeadlineDate(deadline.date);
  const rel = relativeDeadline(deadline.date);
  const overdue = tone === 'overdue' || tone === 'past';
  const title = `Deadline ${date} (${overdue ? `überfällig ${rel}` : rel})${deadline.from ? ` – geerbt von „${deadline.from.name}“` : ''}`;
  return (
    <span
      className={cn('inline-flex min-w-0 items-center gap-1', TONE[tone], deadline.from && 'opacity-75', className)}
      title={title}
      aria-label={title}
    >
      <CalendarClock size={iconOnly ? 12 : 13} className="shrink-0" />
      {!iconOnly && (
        <span className="truncate">
          {long ? (
            <>
              Deadline {date} · {overdue ? `überfällig ${rel}` : rel}
              {deadline.from && <span className="text-muted"> · von {deadline.from.name}</span>}
            </>
          ) : overdue ? (
            `überfällig`
          ) : (
            rel
          )}
        </span>
      )}
    </span>
  );
}

/** Eingabe der eigenen Deadline; leer = erbt (Hinweis zeigt die geerbte) */
export function DeadlineField({
  value,
  onChange,
  inherited,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  inherited: EffectiveDeadline | null;
}) {
  return (
    <div className="block">
      <span className="mb-1.5 block text-[0.8125rem] font-medium text-ink/80">Deadline</span>
      <div className="flex items-center gap-1.5">
        <Input
          type="date"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
          className={cn('h-9 flex-1 [color-scheme:dark]', !value && 'text-muted')}
          aria-label="Deadline"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-ink/[0.06] hover:text-ink"
            aria-label="Deadline entfernen"
            title={inherited ? 'Entfernen – dann gilt wieder die geerbte' : 'Entfernen'}
          >
            <X size={15} />
          </button>
        )}
      </div>
      <span className="mt-1 block text-[0.7188rem] text-muted">
        {value
          ? inherited
            ? `Eigene Deadline – ersetzt die geerbte (${formatDeadlineDate(inherited.date)} von „${inherited.from?.name ?? ''}“).`
            : 'Gilt auch für alles darin, das keine eigene Deadline hat.'
          : inherited
            ? `Leer – erbt ${formatDeadlineDate(inherited.date)} (${relativeDeadline(inherited.date)}) von „${inherited.from?.name ?? ''}“.`
            : 'Optional. Leer = keine Deadline.'}
      </span>
    </div>
  );
}
