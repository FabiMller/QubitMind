import { cn } from '../../utils/cn';
import { inputClass } from '../ui/Field';

interface Option<T extends string> {
  value: T;
  label: string;
  display: string;
}

/** Trennzeichen-Auswahl mit monospaced Vorschau */
export function SeparatorPicker<T extends string>({
  label,
  options,
  value,
  onChange,
  customValue,
  onCustomChange,
  customPlaceholder,
}: {
  label: string;
  options: Option<T>[];
  value: T | 'custom';
  onChange: (v: T | 'custom') => void;
  customValue: string;
  onCustomChange: (v: string) => void;
  customPlaceholder: string;
}) {
  return (
    <div>
      <div className="mb-2 text-[0.8125rem] font-medium text-ink/80">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[0.7812rem] transition-colors',
              value === o.value ? 'border-accent-fg/40 bg-accent/40 text-ink' : 'border-line text-muted hover:border-ink/20 hover:text-ink',
            )}
          >
            {o.label}
            <code className="rounded bg-ink/[0.06] px-1 font-mono text-[0.6875rem]">{o.display}</code>
          </button>
        ))}
        <span className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChange('custom')}
            className={cn(
              'inline-flex h-8 items-center rounded-full border px-3 text-[0.7812rem] transition-colors',
              value === 'custom' ? 'border-accent-fg/40 bg-accent/40 text-ink' : 'border-line text-muted hover:border-ink/20 hover:text-ink',
            )}
          >
            Eigenes
          </button>
          {value === 'custom' && (
            <input
              autoFocus
              value={customValue}
              onChange={(e) => onCustomChange(e.target.value)}
              placeholder={customPlaceholder}
              className={cn(inputClass, 'h-7 w-20 px-2 font-mono text-[0.75rem]')}
              spellCheck={false}
            />
          )}
        </span>
      </div>
    </div>
  );
}
