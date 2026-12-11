import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, RotateCcw } from 'lucide-react';
import type { Card, CardBlock } from '../../types/models';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { cn } from '../../utils/cn';
import { PagedCardSide } from './PagedCardSide';
import { StarButton } from '../library/StarButton';

/**
 * Karte ansehen (aus der Kartenliste eines Decks): antippen dreht sie um,
 * Stift oben rechts öffnet den Editor, Pfeile blättern durch die Liste.
 */
export function CardPreviewModal({
  cards,
  index,
  onIndexChange,
  onClose,
  onEdit,
  onStar,
}: {
  /** Liste, durch die geblättert wird (z. B. die gefilterten Karten) */
  cards: Card[];
  /** Index der gezeigten Karte – `null` = geschlossen */
  index: number | null;
  onIndexChange: (i: number) => void;
  onClose: () => void;
  onEdit: (card: Card) => void;
  /** Stern setzen/entfernen (fehlt → kein Stern) */
  onStar?: (card: Card) => void;
}) {
  const card = index !== null ? cards[index] : undefined;
  const [back, setBack] = useState(false);
  useEffect(() => setBack(false), [card?.id]);

  // ←/→ blättern, Leertaste dreht um
  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && index > 0) onIndexChange(index - 1);
      else if (e.key === 'ArrowRight' && index < cards.length - 1) onIndexChange(index + 1);
      else if (e.key === ' ') {
        e.preventDefault();
        setBack((b) => !b);
      } else if (e.key.toLowerCase() === 'e' && card) onEdit(card);
      else if (e.key.toLowerCase() === 's' && card && onStar) onStar(card);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, cards.length, card, onIndexChange, onEdit, onStar]);

  if (index === null || !card) return null;

  return (
    <Modal
      open
      onClose={onClose}
      title={
        <span className="text-[0.9375rem] font-medium text-muted">
          Karte <span className="tabular-nums text-ink">{index + 1}</span> von <span className="tabular-nums">{cards.length}</span>
        </span>
      }
      className="sm:max-w-2xl"
    >
      <div className="px-4 pb-5 pt-2 sm:px-6">
        <div key={card.id} className="[perspective:2000px]">
          <div
            role="button"
            tabIndex={-1}
            aria-label={back ? 'Vorderseite zeigen' : 'Rückseite zeigen'}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('[data-no-flip], button, a, input, textarea')) return;
              setBack((b) => !b);
            }}
            className={cn(
              'relative grid cursor-pointer grid-cols-[minmax(0,1fr)] transition-transform duration-500 [transform-style:preserve-3d] [transition-timing-function:cubic-bezier(0.3,0.7,0.2,1)]',
              back && '[transform:rotateY(180deg)]',
            )}
          >
            <Face label="Vorderseite" blocks={card.front_blocks} hidden={back} onEdit={() => onEdit(card)} starred={!!card.starred_at} onStar={onStar && (() => onStar(card))} />
            <Face label="Rückseite" blocks={card.back_blocks} hidden={!back} back onEdit={() => onEdit(card)} starred={!!card.starred_at} onStar={onStar && (() => onStar(card))} />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <Button variant="ghost" size="icon" onClick={() => onIndexChange(index - 1)} disabled={index === 0} aria-label="Vorherige Karte">
            <ChevronLeft size={18} />
          </Button>
          <Button onClick={() => setBack((b) => !b)} className="rounded-full">
            <RotateCcw size={14} /> {back ? 'Vorderseite' : 'Rückseite'}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onIndexChange(index + 1)}
            disabled={index === cards.length - 1}
            aria-label="Nächste Karte"
          >
            <ChevronRight size={18} />
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function Face({
  label,
  blocks,
  hidden,
  back,
  onEdit,
  starred,
  onStar,
}: {
  label: string;
  blocks: CardBlock[];
  hidden: boolean;
  back?: boolean;
  onEdit: () => void;
  starred: boolean;
  onStar?: () => void;
}) {
  const centered = blocks.length === 1 && blocks[0].type === 'text' && blocks[0].content.length < 90 && !blocks[0].content.includes('\n');
  return (
    <div
      aria-hidden={hidden}
      className={cn(
        'flex h-[clamp(16rem,calc(100dvh-16rem),30rem)] flex-col rounded-2xl border border-line bg-app/60 px-4 pb-4 pt-3 [backface-visibility:hidden] [grid-area:1/1] sm:px-8 sm:pb-5',
        back && '[transform:rotateY(180deg)]',
        hidden && 'pointer-events-none',
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[0.75rem] font-medium text-muted">{label}</span>
        <span className="ml-auto" />
        {onStar && <StarButton starred={starred} onToggle={onStar} size={15} className="rounded-full" />}
        <button
          type="button"
          onClick={onEdit}
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
          aria-label="Karte bearbeiten"
          title="Bearbeiten (E)"
        >
          <Pencil size={15} />
        </button>
      </div>
      <PagedCardSide
        blocks={blocks}
        centered={centered}
        maxPlotHeight={280}
        className={cn(
          '[&_.card-content]:text-[1rem] sm:[&_.card-content]:text-[1.0625rem]',
          centered && '[&_.card-content]:text-[1.25rem] sm:[&_.card-content]:text-[1.375rem] [&_.card-content]:font-medium',
        )}
      />
    </div>
  );
}
