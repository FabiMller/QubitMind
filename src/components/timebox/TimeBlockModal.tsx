import { useEffect, useRef, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import type { IconValue, TimeBlock } from '../../types/models';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input, Textarea } from '../ui/Field';
import { IconPicker } from '../icons/IconPicker';
import { timeBlockStore } from '../../services/timebox/timeBlocks';
import { dayKey } from '../../utils/date';
import { cn } from '../../utils/cn';
import { DAY_MIN, DEFAULT_TIMEBOX_COLOR, MIN_DURATION, TIMEBOX_COLORS, atMinutes, fmtTime, minutesOf } from './timeboxUtils';

/** Was der Dialog bearbeitet: bestehender Block oder neuer Entwurf (Tag + Zeitspanne) */
export type TimeBlockDraft = { block: TimeBlock } | { day: Date; startMin: number; endMin: number; title?: string; description?: string };

const parseTime = (v: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};

/**
 * Zeitblock anlegen/bearbeiten: Titel, Beschreibung (optional), Symbol, Farbe, Tag und Zeitspanne.
 */
export function TimeBlockModal({ draft, onClose }: { draft: TimeBlockDraft | null; onClose: () => void }) {
  const editing = draft && 'block' in draft ? draft.block : null;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState<IconValue | null>(null);
  const [color, setColor] = useState(DEFAULT_TIMEBOX_COLOR);
  const [date, setDate] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  // Felder bei jedem Öffnen aus Block bzw. Entwurf befüllen
  useEffect(() => {
    if (!draft) return;
    if ('block' in draft) {
      const s = new Date(draft.block.start);
      const e = new Date(draft.block.end);
      setTitle(draft.block.title);
      setDescription(draft.block.description);
      setIcon(draft.block.icon);
      setColor(draft.block.color);
      setDate(dayKey(s));
      setFrom(fmtTime(minutesOf(s)));
      setTo(dayKey(e) !== dayKey(s) ? '00:00' : fmtTime(minutesOf(e)));
    } else {
      setTitle(draft.title ?? '');
      setDescription(draft.description ?? '');
      setIcon(null);
      setColor(DEFAULT_TIMEBOX_COLOR);
      setDate(dayKey(draft.day));
      setFrom(fmtTime(draft.startMin));
      setTo(draft.endMin >= DAY_MIN ? '00:00' : fmtTime(draft.endMin));
    }
    window.setTimeout(() => titleRef.current?.focus(), 50);
  }, [draft]);

  const startMin = parseTime(from);
  // „00:00“ als Ende bedeutet Mitternacht am Tagesende
  const rawEnd = parseTime(to);
  const endMin = rawEnd === 0 ? DAY_MIN : rawEnd;
  const timeError =
    startMin === null || endMin === null
      ? 'Bitte Uhrzeiten angeben.'
      : endMin - startMin < MIN_DURATION
        ? `Das Zeitfenster muss mindestens ${MIN_DURATION} Minuten lang sein.`
        : null;
  const valid = title.trim().length > 0 && !!date && !timeError;

  const save = async () => {
    if (!valid || startMin === null || endMin === null) return;
    const [y, m, d] = date.split('-').map(Number);
    const day = new Date(y, m - 1, d);
    const data = {
      title: title.trim(),
      description: description.trim(),
      icon,
      color,
      start: atMinutes(day, startMin).toISOString(),
      end: atMinutes(day, endMin).toISOString(),
    };
    if (editing) await timeBlockStore.update(editing.id, data);
    else await timeBlockStore.create(data);
    onClose();
  };

  const remove = async () => {
    if (!editing) return;
    await timeBlockStore.remove(editing.id);
    onClose();
  };

  return (
    <Modal
      open={draft !== null}
      onClose={onClose}
      title={editing ? 'Zeitfenster bearbeiten' : 'Neues Zeitfenster'}
      footer={
        <>
          {editing && (
            <Button variant="ghost" className="mr-auto text-danger" onClick={remove}>
              <Trash2 size={15} /> Löschen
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
        <IconPicker
          inline
          value={icon}
          onChange={setIcon}
          fallback="task"
          beside={
            <Field label="Titel">
              <Input ref={titleRef} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Was erledigst du in diesem Zeitfenster?" maxLength={80} />
            </Field>
          }
        />

        <Field label="Beschreibung (optional)">
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Details, Ziel, Notizen …" />
        </Field>

        <div>
          <span className="mb-1.5 block text-[0.8125rem] font-medium text-ink/80">Farbe</span>
          <div className="flex flex-wrap gap-2">
            {TIMEBOX_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                aria-label={c.name}
                title={c.name}
                aria-pressed={color === c.value}
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110',
                  color === c.value && 'ring-2 ring-ink/70 ring-offset-2 ring-offset-[var(--color-surface)]',
                )}
                style={{ background: c.value }}
              >
                {color === c.value && <Check size={15} className="text-black/70" />}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-3">
          <Field label="Tag">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Von">
            <Input type="time" step={SNAP_SECONDS} value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="Bis">
            <Input type="time" step={SNAP_SECONDS} value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        {timeError && from && to && <p className="-mt-2 text-[0.8125rem] text-danger">{timeError}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

const SNAP_SECONDS = 15 * 60;
