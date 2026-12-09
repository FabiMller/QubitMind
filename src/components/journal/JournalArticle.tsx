import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, Clock, X } from 'lucide-react';
import { formatJournalDate, formatJournalTime, useMediaUrl } from '../../services/journal/entries';
import type { IMediaStorage } from '../../services/media/IMediaStorage';
import type { JournalMedia } from '../../types/models';
import { cn } from '../../utils/cn';

/*
 * Gemeinsame Bausteine für Lese- und Bearbeitungsansicht eines Journal-Eintrags –
 * beide sehen dadurch exakt gleich aus (Zeitungs-Look in Newsreader).
 */

/** Rahmen des Artikels */
export function JournalArticle({ children }: { children: ReactNode }) {
  return (
    <article className="rounded-2xl border border-line bg-card px-5 py-6 font-journal sm:px-8 sm:py-8">
      {children}
      <div className="clear-both" />
    </article>
  );
}

/** Datumszeile wie im Zeitungskopf */
export function JournalDateLine({ iso, onChange }: { iso: string; onChange?: (iso: string) => void }) {
  return (
    <div className="relative flex items-center justify-between gap-3 border-y-2 border-double border-ink/70 py-1.5 text-[0.75rem] uppercase tracking-[0.12em] text-ink/80">
      {onChange ? (
        <DateTimeEditor iso={iso} onChange={onChange} />
      ) : (
        <>
          <span>{formatJournalDate(iso)}</span>
          <span className="shrink-0">{formatJournalTime(iso)}</span>
        </>
      )}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Beim Bearbeiten: Datum und Uhrzeit als ein langer Button. Ein Klick öffnet darunter ein kleines Feld mit
 * sichtbaren Datums-/Zeitfeldern – funktioniert so in allen Browsern (auch Safari am Mac, wo
 * Zeitfelder keine Auswahl-Popups haben).
 */
function DateTimeEditor({ iso, onChange }: { iso: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);

  const d = new Date(iso);
  const dateValue = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timeValue = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  /** Neues Datum bzw. neue Uhrzeit (Ortszeit) übernehmen, der andere Teil bleibt */
  const apply = (date: string, time: string) => {
    const next = new Date(`${date}T${time}`);
    if (!Number.isNaN(next.getTime())) onChange(next.toISOString());
  };

  // Passendes Feld fokussieren; schließen per Esc oder Klick außerhalb
  useEffect(() => {
    if (!open) return;
    dateRef.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('[data-datetime-trigger]')) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const inputClass =
    'h-9 w-full rounded-lg border border-line bg-card px-2.5 text-[0.875rem] text-ink focus:border-accent-fg/60 focus:outline-none focus:ring-2 focus:ring-accent/50';

  return (
    <>
      {/* Ein langer Button über die ganze Zeile: Datum links, Uhrzeit rechts */}
      <button
        type="button"
        data-datetime-trigger
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Datum und Uhrzeit ändern"
        className={cn(
          '-my-0.5 flex w-full min-w-0 items-center gap-3 rounded-md border px-2.5 py-1 uppercase tracking-[0.12em] text-ink/90 transition-colors',
          open ? 'border-ink/30 bg-ink/[0.14]' : 'border-ink/15 bg-ink/[0.09] hover:border-ink/25 hover:bg-ink/[0.12]',
        )}
      >
        <CalendarDays size={13} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{formatJournalDate(iso)}</span>
        <Clock size={13} className="shrink-0" />
        <span className="shrink-0">{formatJournalTime(iso)}</span>
      </button>
      {open && (
        <div
          ref={panel}
          className={cn(
            'absolute top-full z-20 mt-2 w-[15rem] animate-fade-in rounded-xl border border-line bg-card p-3 font-sans normal-case tracking-normal shadow-[0_12px_32px_-12px_rgba(0,0,0,0.3)]',
            'left-0',
          )}
        >
          <div className="grid gap-2.5">
            <label className="grid gap-1 text-[0.75rem] font-medium text-muted">
              Datum
              <input ref={dateRef} type="date" value={dateValue} onChange={(e) => e.target.value && apply(e.target.value, timeValue)} className={inputClass} />
            </label>
            <label className="grid gap-1 text-[0.75rem] font-medium text-muted">
              Uhrzeit
              <input ref={timeRef} type="time" value={timeValue} onChange={(e) => e.target.value && apply(dateValue, e.target.value)} className={inputClass} />
            </label>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-0.5 h-8 rounded-lg bg-accent text-[0.8125rem] font-medium text-accent-ink hover:bg-accent/90"
            >
              Fertig
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export const JOURNAL_TITLE_CLASS = 'mt-5 text-[1.875rem] font-extrabold leading-[1.1] tracking-[-0.01em] text-ink sm:text-[2.5rem]';

/** Fließtext: Absätze per Leerzeile, Initiale wie in der Zeitung */
export const JOURNAL_BODY_CLASS =
  'mt-5 whitespace-pre-wrap break-words text-[1.0625rem] leading-[1.8] text-ink sm:text-[1.125rem] ' +
  'first-letter:float-left first-letter:mr-2 first-letter:mt-1 first-letter:text-[3.4em] first-letter:font-extrabold first-letter:leading-[0.8]';

/**
 * Text direkt im Artikel bearbeiten (gleiches Aussehen wie beim Lesen, umfließt Bilder).
 * Unkontrolliert: der Startwert wird einmal gesetzt, Änderungen kommen über onChange.
 */
export function EditableText({
  initial,
  onChange,
  placeholder,
  label,
  className,
  singleLine,
}: {
  initial: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className: string;
  singleLine?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(!initial);
  useLayoutEffect(() => {
    if (ref.current) ref.current.textContent = initial;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    // Platzhalter als eigenes Element statt ::before – Safari/WebKit lässt in ein leeres Feld mit
    // ::before-Platzhalter + ::first-letter-Regeln (Initiale) sonst nichts eintippen
    <div className="relative">
      {empty && (
        <div
          aria-hidden
          className={cn(
            className,
            // mt-0: der obere Abstand des Felds liegt bereits außerhalb dieses Rahmens (Margin-Collapsing)
            'pointer-events-none absolute inset-x-0 top-0 mt-0 text-ink/25',
            // Platzhalter ohne Initiale
            'first-letter:float-none first-letter:m-0 first-letter:text-[1em] first-letter:font-[inherit] first-letter:leading-[inherit]',
          )}
        >
          {placeholder}
        </div>
      )}
      <div
        ref={ref}
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        role="textbox"
        aria-label={label}
        aria-multiline={!singleLine}
        aria-placeholder={placeholder}
        className={cn(className, 'relative cursor-text outline-none')}
        onKeyDown={(e) => singleLine && e.key === 'Enter' && e.preventDefault()}
        onInput={(e) => {
          const el = e.currentTarget;
          // Leeres Feld wirklich leeren (Browser lassen oft ein <br> zurück)
          if (el.innerText === '\n') el.textContent = '';
          const value = singleLine ? el.innerText.replace(/\n/g, ' ') : el.innerText;
          setEmpty(value.length === 0);
          onChange(value);
        }}
      />
    </div>
  );
}

interface MediaProps {
  items: JournalMedia[];
  media: IMediaStorage;
  onOpen: (index: number) => void;
  /** Nur beim Bearbeiten: Medium entfernen */
  onRemove?: (id: string) => void;
  /** Nur beim Bearbeiten: steht direkt unter den Medien (z. B. Aufnehmen/Hochladen) */
  footer?: ReactNode;
}

/** Höhe des Bildstreifens (rem) – Medien bleiben im Verhältnis zum Text */
const STRIP_HEIGHT = 15;

const ratioOf = (m: JournalMedia) => (m.width && m.height ? m.width / m.height : m.kind === 'video' ? 16 / 9 : 4 / 3);

/**
 * Medien im Zeitungssatz, ohne Beschnitt (Originalverhältnis):
 * - ein einzelnes Hochformat steht rechts im Text, der Text umfließt es
 * - sonst ein waagrechter Bildstreifen (gleiche Höhe, wischbar), darunter Punkte je Bild
 */
export function JournalMediaLayout({ items, media, onOpen, onRemove, footer }: MediaProps) {
  if (items.length === 0) return footer ? <div className="mt-5">{footer}</div> : null;

  if (items.length === 1 && ratioOf(items[0]) < 1) {
    return (
      <div className="float-right mb-3 ml-4 mt-6 w-[44%] sm:ml-6 sm:w-[38%]">
        <MediaItem item={items[0]} media={media} onOpen={() => onOpen(0)} onRemove={onRemove && (() => onRemove(items[0].id))} />
        {footer && <div className="mt-3">{footer}</div>}
      </div>
    );
  }
  return <MediaStrip items={items} media={media} onOpen={onOpen} onRemove={onRemove} footer={footer} />;
}

/**
 * Bildstreifen: passt alles in die Breite, steht er mittig; sonst wischbar mit Einrasten je Bild.
 * Punkte darunter: einer je Bild, die gerade (größtenteils) sichtbaren sind hell; Klick springt hin.
 */
function MediaStrip({ items, media, onOpen, onRemove, footer }: MediaProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [visible, setVisible] = useState<Set<number>>(() => new Set(items.map((_, i) => i)));

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const current = new Set<number>();
    const io = new IntersectionObserver(
      (records) => {
        for (const r of records) {
          const i = Number((r.target as HTMLElement).dataset.index);
          if (r.intersectionRatio >= 0.6) current.add(i);
          else current.delete(i);
        }
        setVisible(new Set(current));
      },
      { root, threshold: [0, 0.6, 1] },
    );
    itemRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [items]);

  const scrollTo = (i: number) => itemRefs.current[i]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });

  return (
    <div className="mt-5">
      <div ref={scroller} className="no-scrollbar snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
        {/* w-max + mx-auto: mittig, solange alles passt – sonst normal scrollbar */}
        <div className="mx-auto flex w-max gap-2">
          {items.map((m, i) => (
            <div
              key={m.id}
              ref={(el) => (itemRefs.current[i] = el)}
              data-index={i}
              className="shrink-0 snap-center"
              style={{ height: `${STRIP_HEIGHT}rem`, width: `${STRIP_HEIGHT * ratioOf(m)}rem`, maxWidth: '85vw' }}
            >
              <MediaItem item={m} media={media} onOpen={() => onOpen(i)} onRemove={onRemove && (() => onRemove(m.id))} fill />
            </div>
          ))}
        </div>
      </div>
      {items.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5">
          {items.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => scrollTo(i)}
              className={cn('h-1.5 w-1.5 rounded-full transition-colors duration-200', visible.has(i) ? 'bg-ink/75' : 'bg-ink/20 hover:bg-ink/40')}
              aria-label={`Bild ${i + 1} von ${items.length}`}
              aria-current={visible.has(i) || undefined}
            />
          ))}
        </div>
      )}
      {footer && <div className="mt-3">{footer}</div>}
    </div>
  );
}

function MediaItem({
  item,
  media,
  onOpen,
  onRemove,
  fill,
}: {
  item: JournalMedia;
  media: IMediaStorage;
  onOpen: () => void;
  onRemove?: () => void;
  fill?: boolean;
}) {
  const url = useMediaUrl(media, item.id);
  return (
    <figure className={cn('relative overflow-hidden rounded-lg bg-ink/[0.05]', fill && 'h-full')} style={fill ? undefined : { aspectRatio: ratioOf(item) }}>
      {url &&
        (item.kind === 'image' ? (
          <button type="button" onClick={onOpen} className="block h-full w-full cursor-zoom-in" aria-label="Bild groß anzeigen">
            <img src={url} alt="" className="h-full w-full object-cover transition-transform duration-200 hover:scale-[1.02]" />
          </button>
        ) : (
          // Videos behalten ihre Steuerung (inkl. eigener Vollbild-Taste)
          <video src={`${url}#t=0.1`} controls playsInline preload="metadata" className="h-full w-full bg-black object-contain" />
        ))}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
          aria-label={item.kind === 'image' ? 'Bild entfernen' : 'Video entfernen'}
        >
          <X size={15} />
        </button>
      )}
    </figure>
  );
}
