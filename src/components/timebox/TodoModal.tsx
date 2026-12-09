import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarPlus, Trash2, X } from 'lucide-react';
import type { Todo } from '../../types/models';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input, Textarea, inputClass } from '../ui/Field';
import { todoStore, useTodos } from '../../services/timebox/todos';
import { addDays, dayKey, startOfDay } from '../../utils/date';
import { cn } from '../../utils/cn';
import { allTags, normalizeTags, tagColor } from './todoUtils';
import { startOfWeek } from './timeboxUtils';

/**
 * Todo bearbeiten: Titel, Notizen, Deadline (Datum + optionale Uhrzeit, ein Zeitpunkt – keine Zeitspanne), Tags.
 * `onPlan` (nur im TimeBox-Kalender): Todo als Zeitfenster einplanen.
 */
export function TodoModal({
  todo,
  onClose,
  onPlan,
}: {
  todo: Todo | null;
  onClose: () => void;
  onPlan?: (todo: Todo) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!todo) return;
    setTitle(todo.title);
    setDescription(todo.description);
    setDate(todo.due_date ?? '');
    setTime(todo.due_time ?? '');
    setTags(todo.tags);
    window.setTimeout(() => titleRef.current?.focus(), 50);
  }, [todo]);

  const valid = title.trim().length > 0;

  const data = () => ({
    title: title.trim(),
    description: description.trim(),
    due_date: date || null,
    due_time: date && time ? time : null,
    tags: normalizeTags(tags),
  });

  const save = async () => {
    if (!todo || !valid) return;
    await todoStore.update(todo.id, data());
    onClose();
  };

  const remove = async () => {
    if (!todo) return;
    await todoStore.remove(todo.id);
    onClose();
  };

  const plan = async () => {
    if (!todo || !valid || !onPlan) return;
    await todoStore.update(todo.id, data());
    onPlan({ ...todo, ...data() });
  };

  const today = startOfDay();
  const quickDates = [
    { label: 'Heute', value: dayKey(today) },
    { label: 'Morgen', value: dayKey(addDays(today, 1)) },
    { label: 'Nächste Woche', value: dayKey(addDays(startOfWeek(today), 7)) },
  ];

  return (
    <Modal
      open={todo !== null}
      onClose={onClose}
      title="Aufgabe bearbeiten"
      footer={
        <>
          <Button variant="ghost" className="mr-auto text-danger" onClick={remove}>
            <Trash2 size={15} /> <span className="hidden sm:inline">Löschen</span>
          </Button>
          {onPlan && (
            <Button onClick={plan} disabled={!valid} title="Als Zeitfenster im Kalender einplanen">
              <CalendarPlus size={15} /> <span className="hidden sm:inline">Einplanen</span>
            </Button>
          )}
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={!valid} onClick={save}>
            Speichern
          </Button>
        </>
      }
    >
      <form
        className="space-y-4 px-6 pb-5 pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void save();
        }}
      >
        <Field label="Titel">
          <Input ref={titleRef} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Was ist zu tun?" maxLength={120} />
        </Field>

        <Field label="Beschreibung (optional)">
          <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Notizen, Details, Links …" />
        </Field>

        <div>
          <span className="mb-1.5 block text-[0.8125rem] font-medium text-ink/80">Deadline (optional)</span>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {quickDates.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => setDate(q.value)}
                aria-pressed={date === q.value}
                className={cn(
                  'h-7 rounded-full border px-3 text-[0.75rem] font-medium transition-colors',
                  date === q.value ? 'border-accent-fg/60 bg-accent/20 text-ink' : 'border-line text-muted hover:text-ink',
                )}
              >
                {q.label}
              </button>
            ))}
            {date && (
              <button
                type="button"
                onClick={() => {
                  setDate('');
                  setTime('');
                }}
                className="h-7 rounded-full px-2 text-[0.75rem] text-muted hover:text-danger"
              >
                Keine Deadline
              </button>
            )}
          </div>
          <div className="grid grid-cols-[1.4fr_1fr] gap-3">
            <Input type="date" aria-label="Datum" value={date} onChange={(e) => setDate(e.target.value)} />
            <div className="relative">
              <Input
                type="time"
                aria-label="Uhrzeit"
                step={15 * 60}
                value={time}
                disabled={!date}
                onChange={(e) => setTime(e.target.value)}
                className={cn(!date && 'opacity-50')}
                title={date ? undefined : 'Erst ein Datum wählen'}
              />
              {time && (
                <button
                  type="button"
                  onClick={() => setTime('')}
                  aria-label="Uhrzeit entfernen"
                  className="absolute right-8 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-ink"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
          <p className="mt-1 text-[0.7188rem] text-muted">Mit Deadline erscheint die Aufgabe im TimeBox-Kalender – mit Uhrzeit als Markierung zur passenden Zeit.</p>
        </div>

        <div>
          <span className="mb-1.5 block text-[0.8125rem] font-medium text-ink/80">Tags</span>
          <TagInput value={tags} onChange={setTags} />
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** Farbiger Tag-Chip */
export function TagChip({
  tag,
  active,
  onClick,
  onRemove,
  size = 'sm',
}: {
  tag: string;
  active?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  size?: 'xs' | 'sm';
}) {
  const color = tagColor(tag);
  const Comp = onClick ? 'button' : 'span';
  return (
    <Comp
      {...(onClick ? { type: 'button' as const, onClick, 'aria-pressed': active } : {})}
      className={cn(
        'inline-flex max-w-full shrink-0 items-center gap-1 rounded-full font-medium text-ink',
        size === 'xs' ? 'h-[18px] px-1.5 text-[0.6563rem]' : 'h-6 px-2 text-[0.75rem]',
        onClick && 'transition-[filter] hover:brightness-110',
        active && 'ring-2 ring-ink/60',
      )}
      style={{ background: `color-mix(in srgb, ${color} ${active ? 45 : 22}%, var(--color-surface))` }}
    >
      <span className="truncate">#{tag}</span>
      {onRemove && (
        <span
          role="button"
          tabIndex={0}
          aria-label={`Tag ${tag} entfernen`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onRemove();
          }}
          className="-mr-1 flex h-4 w-4 items-center justify-center rounded-full hover:bg-ink/10"
        >
          <X size={11} />
        </span>
      )}
    </Comp>
  );
}

/** Tags eingeben: Enter/Komma fügt hinzu, Rücktaste entfernt den letzten; Vorschläge aus vorhandenen Tags */
function TagInput({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const todos = useTodos();
  const [text, setText] = useState('');
  const known = useMemo(() => allTags(todos), [todos]);
  const lower = value.map((t) => t.toLowerCase());
  const q = text.trim().replace(/^#/, '').toLowerCase();
  const suggestions = known.filter((t) => !lower.includes(t.toLowerCase()) && (!q || t.toLowerCase().includes(q))).slice(0, 8);

  const add = (t: string) => {
    onChange(normalizeTags([...value, t]));
    setText('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && text.trim()) {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div>
      <div className={cn(inputClass, 'flex min-h-9 flex-wrap items-center gap-1.5 py-1.5 focus-within:border-accent-fg/60 focus-within:ring-2 focus-within:ring-accent/50')}>
        {value.map((t) => (
          <TagChip key={t} tag={t} onRemove={() => onChange(value.filter((x) => x !== t))} />
        ))}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => text.trim() && add(text)}
          placeholder={value.length ? '' : 'z. B. uni, privat … (Enter)'}
          aria-label="Tag hinzufügen"
          className="h-6 min-w-[6rem] flex-1 bg-transparent text-[0.875rem] outline-none placeholder:text-muted/70"
        />
      </div>
      {suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {suggestions.map((t) => (
            <TagChip key={t} tag={t} onClick={() => add(t)} />
          ))}
        </div>
      )}
    </div>
  );
}
