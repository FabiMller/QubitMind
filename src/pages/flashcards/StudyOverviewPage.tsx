import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Layers, Play, RectangleHorizontal, Star } from 'lucide-react';
import { sidePlainText } from '../../utils/cardText';
import { MathTextRenderer } from '../../components/study/MathTextRenderer';
import { DeadlineBadge } from '../../components/library/Deadline';
import { comparePriority, type EffectiveDeadline } from '../../utils/deadline';
import { useLibrary } from '../../hooks/useDeckOverview';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { EntityIcon } from '../../components/icons/EntityIcon';
import { useAppBar } from '../../components/layout/AppBarContext';

function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 11) return 'Guten Morgen';
  if (h < 18) return 'Guten Tag';
  return 'Guten Abend';
}

/**
 * StudySpace › Übersicht (/): Startseite des ganzen Space.
 * Zeigt je Lern-Bereich eine Karte mit dem Wichtigsten. Bisher: Karteikarten.
 * Neuer Bereich → eine weitere <AreaCard> hier (und ein Eintrag in STUDY_AREAS in Sidebar.tsx).
 */
export function StudyOverviewPage() {
  useAppBar(undefined);
  const { data } = useLibrary();

  return (
    <>
      <PageHeader title={greeting()} description="Dein Lernstand auf einen Blick." />
      <h2 className="mb-3 text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-muted">Lern-Bereiche</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <FlashcardsArea data={data} />
      </div>
    </>
  );
}

function FlashcardsArea({ data }: { data: ReturnType<typeof useLibrary>['data'] }) {
  const navigate = useNavigate();
  const decks = data?.decks ?? [];
  const prio = (id: string, starred?: string | null) => ({ deadline: data?.deadlines.get(id), starred: !!starred });
  // Wie auf der Karteikarten-Startseite: markierte Decks zuerst
  const dueDecks = decks
    .map((d) => ({ ...d, toStudy: d.stats.reviewDue + d.stats.learningDue + d.stats.newAvailable }))
    .filter((d) => d.toStudy > 0)
    .sort((a, b) => comparePriority(prio(a.deck.id, a.deck.starred_at), prio(b.deck.id, b.deck.starred_at)) || b.toStudy - a.toStudy);
  const totalToStudy = dueDecks.reduce((a, d) => a + d.toStudy, 0);

  const newest = (a: { starred_at?: string | null }, b: { starred_at?: string | null }) => (b.starred_at ?? '').localeCompare(a.starred_at ?? '');
  // Deadline zuerst, dann zuletzt markiert
  const starredFolders = (data?.folders ?? []).filter((f) => f.starred_at).sort((a, b) => comparePriority(prio(a.id), prio(b.id)) || newest(a, b));
  const starredDecks = decks.filter((d) => d.deck.starred_at).sort((a, b) => comparePriority(prio(a.deck.id), prio(b.deck.id)) || newest(a.deck, b.deck));
  const starredCards = decks
    .flatMap((d) => d.cards.filter((c) => c.starred_at).map((card) => ({ card, deck: d.deck })))
    .sort((a, b) => comparePriority(prio(a.deck.id), prio(b.deck.id)) || newest(a.card, b.card));
  const starredCount = starredFolders.length + starredDecks.length + starredCards.length;

  // Feste Größe: Platz für 4 Zeilen in zwei Abschnitten. Markierte zuerst, Rest mit „Heute lernen“ auffüllen.
  const starredRows = [
    ...starredFolders.map((f) => (
      <MiniRow
        key={f.id}
        to={`/folder/${f.id}`}
        icon={<EntityIcon icon={f.icon} fallback="folder" size={15} />}
        title={f.name}
        starred
        deadline={data?.deadlines.get(f.id)}
      />
    )),
    ...starredDecks.map(({ deck, stats }) => (
      <MiniRow
        key={deck.id}
        to={`/deck/${deck.id}`}
        icon={<EntityIcon icon={deck.icon} fallback="deck" size={15} />}
        title={deck.title}
        meta={cardCount(stats.total)}
        starred
        deadline={data?.deadlines.get(deck.id)}
      />
    )),
    ...starredCards.map(({ card, deck }) => {
      const front = sidePlainText(card.front_blocks.filter((b) => b.type === 'text'));
      return (
        <MiniRow
          key={card.id}
          to={`/deck/${deck.id}?card=${card.id}`}
          icon={<RectangleHorizontal size={15} />}
          title={front ? <MathTextRenderer text={front} inline /> : <span className="italic text-muted">Medien-Karte</span>}
          meta={deck.title}
          starred
        />
      );
    }),
  ];
  const shownStarred = Math.min(starredCount, SLOTS);
  const shownDue = Math.min(dueDecks.length, SLOTS - shownStarred);

  return (
    <AreaCard
      to="/flashcards"
      icon={<Layers size={18} />}
      title="Karteikarten"
      summary={
        !decks.length
          ? 'Noch keine Decks'
          : totalToStudy > 0
            ? `Heute warten ${totalToStudy} Karten in ${dueDecks.length} ${dueDecks.length === 1 ? 'Deck' : 'Decks'} auf dich.`
            : 'Für heute ist alles erledigt. Schön!'
      }
    >
      {/* Feste Höhe: 2 Überschriften + 4 Zeilen (siehe SLOTS) */}
      <div className="h-[16.5rem] space-y-5 overflow-hidden">
        {shownStarred > 0 && (
          <MiniSection title="Markiert" more={starredCount > shownStarred ? { to: '/flashcards', label: `Alle ${starredCount}` } : undefined}>
            {starredRows.slice(0, shownStarred)}
          </MiniSection>
        )}

        {shownDue > 0 && (
          <MiniSection title="Heute lernen" more={dueDecks.length > shownDue ? { to: '/flashcards', label: `Alle ${dueDecks.length}` } : undefined}>
            {dueDecks.slice(0, shownDue).map(({ deck, toStudy }) => (
              <li key={deck.id} className="flex h-11 items-center gap-3 rounded-xl bg-ink/[0.03] pl-3 pr-1.5">
                <EntityIcon icon={deck.icon} fallback="deck" size={15} className="shrink-0 text-ink/70" />
                <Link to={`/deck/${deck.id}`} className="min-w-0 flex-1 truncate text-[0.875rem] hover:underline">
                  {deck.title}
                </Link>
                {deck.starred_at && <Star size={12} className="shrink-0 fill-amber-400 text-amber-400" aria-label="Markiert" />}
                <DeadlineBadge deadline={data?.deadlines.get(deck.id)} className="shrink-0 text-[0.75rem]" />
                <span className="shrink-0 text-[0.75rem] tabular-nums text-muted">{toStudy}</span>
                <Button size="sm" variant="primary" className="rounded-full" onClick={() => navigate(`/deck/${deck.id}/study`)}>
                  <Play size={11} className="fill-current" /> Lernen
                </Button>
              </li>
            ))}
          </MiniSection>
        )}

        {shownStarred === 0 && shownDue === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-[0.8438rem] text-muted">
            {decks.length ? 'Nichts markiert und für heute alles gelernt.' : 'Lege dein erstes Deck an.'}
            <Button size="sm" onClick={() => navigate('/flashcards')}>
              Zu den Karteikarten
            </Button>
          </div>
        )}
      </div>
    </AreaCard>
  );
}

/** Zeilen, die in die Karte passen (Größe: z. B. 1 markiertes Deck + 1 Ordner + 2 Decks) */
const SLOTS = 4;
const cardCount = (n: number) => `${n} ${n === 1 ? 'Karte' : 'Karten'}`;

/** Abschnitt wie auf der Karteikarten-Startseite, kompakt */
function MiniSection({ title, more, children }: { title: string; more?: { to: string; label: string }; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-[0.8125rem] font-semibold">{title}</h3>
        {more && (
          <Link to={more.to} className="text-[0.75rem] text-muted hover:text-ink hover:underline">
            {more.label}
          </Link>
        )}
      </div>
      <ul className="space-y-1.5">{children}</ul>
    </div>
  );
}

function MiniRow({
  to,
  icon,
  title,
  meta,
  starred,
  deadline,
}: {
  to: string;
  icon: ReactNode;
  title: ReactNode;
  meta?: string;
  starred?: boolean;
  deadline?: EffectiveDeadline | null;
}) {
  return (
    <li>
      <Link to={to} className="flex h-11 items-center gap-3 rounded-xl bg-ink/[0.03] px-3 transition-colors hover:bg-ink/[0.06]">
        <span className="shrink-0 text-ink/70">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-[0.875rem]">{title}</span>
        <DeadlineBadge deadline={deadline} className="shrink-0 text-[0.75rem]" />
        {meta && <span className="max-w-[40%] shrink-0 truncate text-[0.75rem] text-muted">{meta}</span>}
        {starred && <Star size={12} className="shrink-0 fill-amber-400 text-amber-400" aria-label="Markiert" />}
      </Link>
    </li>
  );
}

/** Karte eines Lern-Bereichs: Kopf (öffnet den Bereich) + Inhalt */
function AreaCard({ to, icon, title, summary, children }: { to: string; icon: ReactNode; title: string; summary: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-card p-4 md:p-5">
      <Link to={to} className="group -m-1 mb-4 flex items-center gap-3 rounded-xl p-1">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink/[0.05] text-ink/80">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[1rem] font-semibold">{title}</span>
          <span className="block truncate text-[0.8125rem] text-muted">{summary}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
      </Link>
      {children}
    </section>
  );
}
