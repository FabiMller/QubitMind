import { Link } from 'react-router-dom';
import { Image as ImageIcon, Video } from 'lucide-react';
import { useRepository } from '../../services/repository/RepositoryProvider';
import { formatJournalShortDate, formatJournalTime, useMediaUrl } from '../../services/journal/entries';
import type { JournalEntry } from '../../types/models';
import { cn } from '../../utils/cn';

/** Seitenverhältnis (Breite/Höhe) der Kachel: wie das Titelbild, Text-Kacheln je nach Textlänge */
export function tileRatio(entry: JournalEntry): number {
  const cover = entry.media.find((m) => m.kind === 'image') ?? entry.media.find((m) => m.kind === 'video');
  // Bewusst eng begrenzt → Kacheln unterscheiden sich sichtbar, aber nicht extrem
  if (cover?.width && cover.height) return Math.min(1.35, Math.max(0.75, cover.width / cover.height));
  if (cover) return 0.8;
  const len = entry.title.length * 2 + entry.text.length;
  return len < 120 ? 1 : len < 400 ? 0.9 : 0.8;
}

/**
 * Kachel eines Journal-Eintrags: im Hintergrund leicht verschwommen das erste Bild
 * (sonst das erste Video, sonst der Text), im Vordergrund Datum und Uhrzeit.
 */
export function JournalTile({ entry }: { entry: JournalEntry }) {
  const { media } = useRepository();
  const cover = entry.media.find((m) => m.kind === 'image') ?? entry.media.find((m) => m.kind === 'video');
  const url = useMediaUrl(media, cover?.id);
  const visual = !!cover;
  const images = entry.media.filter((m) => m.kind === 'image').length;
  const videos = entry.media.length - images;

  return (
    <Link
      to={`/journal/${entry.id}`}
      style={{ aspectRatio: tileRatio(entry) }}
      // Beim Hover leicht vergrößern (sicher, seit Text-Kacheln keinen CSS-Blur-Filter mehr nutzen)
      className="group relative block overflow-hidden rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[transform,border-color,box-shadow] duration-200 ease-out hover:scale-[1.02] hover:border-ink/25 hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.6)] motion-reduce:hover:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      {/* Hintergrund (leicht verschwommen) */}
      {visual ? (
        <div className="absolute inset-0 scale-105 blur-[1.5px]" aria-hidden>
          {url &&
            (cover.kind === 'image' ? (
              <img src={url} alt="" className="h-full w-full object-cover" />
            ) : (
              // #t=0.1 → erstes Bild wird auch in iOS Safari angezeigt
              <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
            ))}
        </div>
      ) : (
        // Text unscharf per text-shadow (durchsichtige Schrift + weicher Schatten) statt CSS-Filter:
        // Safari zeichnet geblurrten Text in abgerundeten Kacheln sonst mit farbigem Balken am Rand
        <div
          className="absolute inset-0 overflow-hidden px-5 py-6 text-transparent [text-shadow:0_0_3px_color-mix(in_srgb,var(--color-text)_65%,transparent)]"
          aria-hidden
        >
          {entry.title && <div className="mb-2 font-journal text-[1.25rem] font-extrabold leading-tight">{entry.title}</div>}
          <p className="whitespace-pre-line font-journal text-[0.8125rem] leading-relaxed">{entry.text}</p>
        </div>
      )}
      {/* Abdunkeln bzw. Aufhellen für gut lesbares Datum */}
      <div
        className={cn('absolute inset-0 transition-colors duration-150', visual ? 'bg-black/35 group-hover:bg-black/20' : 'bg-card/45 group-hover:bg-card/25')}
        aria-hidden
      />

      {/* Vordergrund: Datum + Uhrzeit */}
      <div className={cn('relative flex h-full flex-col items-center justify-center px-3 text-center', visual ? 'text-white' : 'text-ink')}>
        <div className="font-journal text-[1.375rem] font-extrabold leading-tight tracking-[-0.01em] sm:text-[1.5rem]">
          {formatJournalShortDate(entry.created_at)}
        </div>
        <div className={cn('mt-1 font-journal text-[0.8125rem] italic', visual ? 'text-white/85' : 'text-muted')}>
          {formatJournalTime(entry.created_at)}
        </div>
      </div>

      {/* Anzahl Medien */}
      {entry.media.length > 0 && (
        <div className="absolute bottom-2 right-2 flex items-center gap-2 rounded-full bg-black/45 px-2 py-0.5 text-[0.6875rem] font-medium text-white">
          {images > 0 && (
            <span className="flex items-center gap-1">
              <ImageIcon size={12} /> {images}
            </span>
          )}
          {videos > 0 && (
            <span className="flex items-center gap-1">
              <Video size={12} /> {videos}
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
