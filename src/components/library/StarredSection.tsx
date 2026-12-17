import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Play } from 'lucide-react';
import type { Library } from '../../hooks/useDeckOverview';
import { sidePlainText } from '../../utils/cardText';
import { MathTextRenderer } from '../study/MathTextRenderer';
import { EntityIcon } from '../icons/EntityIcon';
import { DeckTile, FolderTile, SectionTitle, TileGrid } from './Tiles';
import { StarButton } from './StarButton';
import { useLibraryActions } from './LibraryActions';
import { comparePriority } from '../../utils/deadline';
import { Button } from '../ui/Button';
import { StarredStudyDialog } from '../study/StarredStudyDialog';

const newest = (a: { starred_at?: string | null }, b: { starred_at?: string | null }) => (b.starred_at ?? '').localeCompare(a.starred_at ?? '');
const CARD_LIMIT = 6;

/** Startseite Karteikarten: markierte Ordner, Decks und Karten (zuletzt markiert zuerst) */
export function StarredSection({ data }: { data: Library }) {
  const actions = useLibraryActions();
  const [allCards, setAllCards] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);

  const { folders, decks, cards } = useMemo(() => {
    // Deadline zuerst, dann zuletzt markiert
    const dl = (id: string) => ({ deadline: data.deadlines.get(id) });
    const folders = data.folders.filter((f) => f.starred_at).sort((a, b) => comparePriority(dl(a.id), dl(b.id)) || newest(a, b));
    const decks = data.decks.filter((d) => d.deck.starred_at).sort((a, b) => comparePriority(dl(a.deck.id), dl(b.deck.id)) || newest(a.deck, b.deck));
    const cards = data.decks
      .flatMap((d) => d.cards.filter((c) => c.starred_at).map((card) => ({ card, deck: d.deck })))
      .sort((a, b) => comparePriority(dl(a.deck.id), dl(b.deck.id)) || newest(a.card, b.card));
    return { folders, decks, cards };
  }, [data]);

  if (!folders.length && !decks.length && !cards.length) return null;
  const shownCards = allCards ? cards : cards.slice(0, CARD_LIMIT);

  return (
    <section aria-label="Markiert">
      <SectionTitle
        actions={
          <Button size="sm" variant="primary" className="rounded-full" onClick={() => setStudyOpen(true)}>
            <Play size={11} className="fill-current" /> Markierte lernen
          </Button>
        }
      >
        Markiert
      </SectionTitle>
      <StarredStudyDialog open={studyOpen} onClose={() => setStudyOpen(false)} data={data} />
      <div className="space-y-4">
        {(folders.length > 0 || decks.length > 0) && (
          <TileGrid>
            {folders.map((f) => {
              const node = data.tree.byId.get(f.id);
              return node ? <FolderTile key={f.id} node={node} deadline={data.deadlines.get(f.id)} /> : null;
            })}
            {decks.map((d) => (
              <DeckTile key={d.deck.id} deck={d.deck} stats={d.stats} deadline={data.deadlines.get(d.deck.id)} />
            ))}
          </TileGrid>
        )}
        {cards.length > 0 && (
          <div>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
              {shownCards.map(({ card, deck }) => {
                const front = sidePlainText(card.front_blocks.filter((b) => b.type === 'text'));
                return (
                  <li key={card.id} className="group flex items-center gap-1 pl-2 pr-3 transition-colors hover:bg-ink/[0.02]">
                    <StarButton starred onToggle={() => void actions.toggleStar({ kind: 'card', item: card })} size={15} />
                    <Link to={`/deck/${deck.id}?card=${card.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3">
                      <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium">
                        {front ? <MathTextRenderer text={front} inline /> : <span className="italic text-muted">Medien-Karte</span>}
                      </span>
                      <span className="hidden max-w-[40%] shrink-0 items-center gap-1.5 truncate text-[0.75rem] text-muted sm:flex">
                        <EntityIcon icon={deck.icon} fallback="deck" size={13} />
                        <span className="truncate">{deck.title}</span>
                      </span>
                      <ChevronRight size={15} className="shrink-0 text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {cards.length > CARD_LIMIT && (
              <button
                type="button"
                onClick={() => setAllCards((v) => !v)}
                className="mt-2 text-[0.8125rem] text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                {allCards ? 'Weniger anzeigen' : `Alle ${cards.length} markierten Karten anzeigen`}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
