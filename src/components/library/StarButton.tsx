import type { MouseEvent } from 'react';
import { Star } from 'lucide-react';
import { cn } from '../../utils/cn';

/** Stern zum Markieren (Ordner, Decks, Karten) – gefüllt = markiert */
export function StarButton({
  starred,
  onToggle,
  size = 16,
  className,
  /** Nicht markiert nur beim Überfahren zeigen (in Kacheln/Listen) */
  subtle,
}: {
  starred: boolean;
  onToggle: () => void;
  size?: number;
  className?: string;
  subtle?: boolean;
}) {
  return (
    <button
      type="button"
      data-no-flip
      onClick={(e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      aria-pressed={starred}
      aria-label={starred ? 'Markierung entfernen' : 'Markieren'}
      title={starred ? 'Markierung entfernen' : 'Markieren'}
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-[color,opacity,background-color] hover:bg-ink/[0.06]',
        starred ? 'text-amber-400' : 'text-muted hover:text-ink',
        subtle && !starred && 'opacity-0 focus:opacity-100 group-hover:opacity-100',
        className,
      )}
    >
      <Star size={size} className={cn(starred && 'fill-current')} />
    </button>
  );
}

export const isStarred = (x: { starred_at?: string | null }) => !!x.starred_at;
