import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Layers, Play } from 'lucide-react';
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
  const due = decks.reduce((a, d) => a + d.stats.reviewDue + d.stats.learningDue, 0);
  const fresh = decks.reduce((a, d) => a + d.stats.newAvailable, 0);
  const cards = decks.reduce((a, d) => a + d.cards.length, 0);
  const dueDecks = decks
    .map((d) => ({ ...d, toStudy: d.stats.reviewDue + d.stats.learningDue + d.stats.newAvailable }))
    .filter((d) => d.toStudy > 0)
    .sort((a, b) => b.toStudy - a.toStudy)
    .slice(0, 3);

  return (
    <AreaCard
      to="/flashcards"
      icon={<Layers size={18} />}
      title="Karteikarten"
      summary={
        due + fresh > 0 ? `Heute ${due + fresh} Karten zu lernen` : decks.length ? 'Für heute alles gelernt' : 'Noch keine Decks'
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <Figure label="Fällig" value={due} />
        <Figure label="Neu" value={fresh} />
        <Figure label="Karten" value={cards} hint={`${decks.length} ${decks.length === 1 ? 'Deck' : 'Decks'}`} />
      </div>

      {dueDecks.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {dueDecks.map(({ deck, toStudy }) => (
            <li key={deck.id} className="flex items-center gap-3 rounded-xl bg-ink/[0.03] py-1.5 pl-3 pr-1.5">
              <EntityIcon icon={deck.icon} fallback="deck" size={15} className="shrink-0 text-ink/70" />
              <Link to={`/deck/${deck.id}`} className="min-w-0 flex-1 truncate text-[0.875rem] hover:underline">
                {deck.title}
              </Link>
              <span className="shrink-0 text-[0.75rem] tabular-nums text-muted">{toStudy}</span>
              <Button size="sm" variant="primary" className="rounded-full" onClick={() => navigate(`/deck/${deck.id}/study`)}>
                <Play size={11} className="fill-current" /> Lernen
              </Button>
            </li>
          ))}
        </ul>
      )}
    </AreaCard>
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

function Figure({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-ink/[0.03] px-3 py-2.5">
      <div className="truncate text-[0.75rem] text-muted">{label}</div>
      <div className="text-[1.25rem] font-semibold leading-tight">{value.toLocaleString('de-DE')}</div>
      {hint && <div className="text-[0.6875rem] text-muted">{hint}</div>}
    </div>
  );
}
