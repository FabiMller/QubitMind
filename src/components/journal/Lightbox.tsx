import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useMediaUrl } from '../../services/journal/entries';
import type { IMediaStorage } from '../../services/media/IMediaStorage';
import type { JournalMedia } from '../../types/models';
import { cn } from '../../utils/cn';

/**
 * Vollbild-Ansicht für Bilder/Videos eines Eintrags.
 * Blättern per Pfeiltasten, Pfeil-Buttons oder Wischen; schließen per Esc, X oder Klick daneben.
 */
export function Lightbox({
  items,
  index,
  media,
  onIndex,
  onClose,
}: {
  items: JournalMedia[];
  index: number | null;
  media: IMediaStorage;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const open = index !== null;
  const count = items.length;
  const swipe = useRef<{ x: number; y: number } | null>(null);
  /** Nach einem Wisch keinen Klick (= Schließen) auslösen */
  const swiped = useRef(false);
  const go = (delta: number) => index !== null && count > 1 && onIndex((index + delta + count) % count);
  const goRef = useRef(go);
  goRef.current = go;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      else if (e.key === 'ArrowLeft') goRef.current(-1);
      else if (e.key === 'ArrowRight') goRef.current(1);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (index === null || !items[index]) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex animate-fade-in select-none items-center justify-center bg-black/90"
      role="dialog"
      aria-modal="true"
      aria-label="Bildansicht"
      onClick={(e) => {
        if (swiped.current) return void (swiped.current = false);
        if (e.target === e.currentTarget) onClose();
      }}
      onPointerDown={(e) => {
        swipe.current = { x: e.clientX, y: e.clientY };
        swiped.current = false;
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
          swiped.current = true;
          go(dx < 0 ? 1 : -1);
        }
      }}
    >
      <LightboxMedia key={items[index].id} item={items[index]} media={media} />

      <button
        type="button"
        onClick={onClose}
        className="pt-safe absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60"
        aria-label="Schließen"
      >
        <X size={22} />
      </button>

      {count > 1 && (
        <>
          <NavButton side="left" onClick={() => go(-1)} />
          <NavButton side="right" onClick={() => go(1)} />
          <div className="pb-safe absolute inset-x-0 bottom-4 flex justify-center gap-1.5">
            {items.map((m, i) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onIndex(i)}
                className={cn('h-1.5 rounded-full transition-all', i === index ? 'w-5 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/70')}
                aria-label={`Bild ${i + 1} von ${count}`}
              />
            ))}
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}

function NavButton({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60 sm:flex',
        side === 'left' ? 'left-4' : 'right-4',
      )}
      aria-label={side === 'left' ? 'Vorheriges Bild' : 'Nächstes Bild'}
    >
      <Icon size={26} />
    </button>
  );
}

function LightboxMedia({ item, media }: { item: JournalMedia; media: IMediaStorage }) {
  const url = useMediaUrl(media, item.id);
  if (!url) return null;
  return item.kind === 'image' ? (
    <img src={url} alt="" draggable={false} className="max-h-[92dvh] max-w-[94vw] rounded-md object-contain shadow-2xl" />
  ) : (
    <video src={url} controls autoPlay playsInline className="max-h-[92dvh] max-w-[94vw] rounded-md bg-black" />
  );
}
