import { useNavigate } from 'react-router-dom';
import { EntityIcon } from '../../components/icons/EntityIcon';
import { Play } from 'lucide-react';
import { useLibrary } from '../../hooks/useDeckOverview';
import { pathLabel } from '../../utils/folderTree';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { SectionTitle } from '../../components/library/Tiles';
import { LibraryRoot, NewButtons } from '../../components/library/LibraryRoot';
import { StarredSection } from '../../components/library/StarredSection';
import { DeadlineBadge } from '../../components/library/Deadline';
import { comparePriority } from '../../utils/deadline';
import { useAppBar } from '../../components/layout/AppBarContext';

/** StudySpace › Karteikarten (/flashcards): Startseite des Bereichs – Bibliothek und „Heute lernen“ */
export function DashboardPage() {
  const { data } = useLibrary();
  const navigate = useNavigate();
  useAppBar('Karteikarten');
  if (!data) return null;

  const dueDecks = data.decks
    .map((d) => ({ ...d, toStudy: d.stats.reviewDue + d.stats.learningDue + d.stats.newAvailable }))
    .filter((d) => d.toStudy > 0)
    // Deadline zuerst, dann markiert, dann Menge
    .sort(
      (a, b) =>
        comparePriority(
          { deadline: data.deadlines.get(a.deck.id), starred: !!a.deck.starred_at },
          { deadline: data.deadlines.get(b.deck.id), starred: !!b.deck.starred_at },
        ) || b.toStudy - a.toStudy,
    );
  const totalToStudy = dueDecks.reduce((a, d) => a + d.toStudy, 0);

  return (
    <>
      <PageHeader
        title="Karteikarten"
        description={
          totalToStudy > 0
            ? `Heute warten ${totalToStudy} Karten in ${dueDecks.length} ${dueDecks.length === 1 ? 'Deck' : 'Decks'} auf dich.`
            : 'Für heute ist alles erledigt. Schön!'
        }
      />

      <StarredSection data={data} />

      <SectionTitle actions={<NewButtons />}>Bibliothek</SectionTitle>
      <LibraryRoot data={data} />

      {dueDecks.length > 0 && (
        <>
          <SectionTitle>Heute lernen</SectionTitle>
          <div className="space-y-2">
            {dueDecks.slice(0, 5).map(({ deck, stats, toStudy }) => (
              <div
                key={deck.id}
                className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 sm:gap-4 sm:px-5 sm:py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink/[0.05] text-ink/70">
                  <EntityIcon icon={deck.icon} fallback="deck" size={17} />
                </div>
                <button type="button" onClick={() => navigate(`/deck/${deck.id}`)} className="min-w-0 flex-1 text-left">
                  <div className="truncate text-[0.9062rem] font-medium">{deck.title}</div>
                  <div className="flex min-w-0 items-center gap-2 text-[0.7812rem] text-muted">
                    <span className="truncate">{deck.folder_id ? pathLabel(data.folders, deck.folder_id) : 'Bibliothek'}</span>
                    <DeadlineBadge deadline={data.deadlines.get(deck.id)} className="shrink-0" />
                  </div>
                </button>
                <div className="hidden gap-4 text-[0.8125rem] text-muted sm:flex">
                  {stats.reviewDue + stats.learningDue > 0 && (
                    <span>
                      <span className="font-medium tabular-nums text-ink">{stats.reviewDue + stats.learningDue}</span> fällig
                    </span>
                  )}
                  {stats.newAvailable > 0 && (
                    <span>
                      <span className="font-medium tabular-nums text-ink">{stats.newAvailable}</span> neu
                    </span>
                  )}
                </div>
                <Button variant="primary" className="rounded-full" onClick={() => navigate(`/deck/${deck.id}/study`)}>
                  <Play size={13} className="fill-current" /> Lernen
                  <span className="sr-only">({toStudy})</span>
                </Button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
