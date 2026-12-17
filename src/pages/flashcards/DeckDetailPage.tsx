import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ChartSpline,
  Check,
  ChevronRight,
  FileInput,
  FolderInput,
  Image as ImageIcon,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  Share,
  Star,
  Trash2,
} from 'lucide-react';
import { useRepoQuery, useRepository } from '../../services/repository/RepositoryProvider';
import type { Card } from '../../types/models';
import { computeDeckStats } from '../../utils/deckStats';
import { cardPlainText, sideKinds, sidePlainText } from '../../utils/cardText';
import { relativeDue, startOfDay } from '../../utils/date';
import { folderPath } from '../../utils/folderTree';
import { Breadcrumbs } from '../../components/ui/Breadcrumbs';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { Menu } from '../../components/ui/Menu';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import { CardEditorModal } from '../../components/editor/CardEditorModal';
import { CardPreviewModal } from '../../components/study/CardPreviewModal';
import { SortableList } from '../../components/library/SortableList';
import { StarButton } from '../../components/library/StarButton';
import { starItem } from '../../components/library/Tiles';
import { DeadlineBadge } from '../../components/library/Deadline';
import { deckDeadline } from '../../utils/deadline';
import { moveCard, sortCards } from '../../utils/cardOrder';
import { MathTextRenderer } from '../../components/study/MathTextRenderer';
import { useLibraryActions } from '../../components/library/LibraryActions';
import { useAppBar } from '../../components/layout/AppBarContext';
import { IconPicker } from '../../components/icons/IconPicker';
import { cn } from '../../utils/cn';

type Filter = 'all' | 'new' | 'learning' | 'mastered' | 'starred';

function bucket(c: Card): Exclude<Filter, 'all' | 'starred'> {
  const s = c.srs_state;
  if (s.state === 'new') return 'new';
  if (s.state === 'review' && s.interval_days >= 21) return 'mastered';
  return 'learning';
}

export function DeckDetailPage() {
  const { deckId = '' } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { repo, invalidate } = useRepository();
  const actions = useLibraryActions();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Card | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  /** Angesehene Karte (Index in `visible`) */
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const { data, loading } = useRepoQuery(
    async (r) => {
      const [deck, cards, logs, folders] = await Promise.all([
        r.getDeck(deckId),
        r.listCards(deckId),
        r.listReviewLogs({ since: startOfDay(), deckId }),
        r.listFolders(),
      ]);
      return { deck, cards, logs, folders };
    },
    [deckId],
  );


  useAppBar(data?.deck?.title ?? 'Deck', data?.deck?.folder_id ? `/folder/${data.deck.folder_id}` : '/library');

  const stats = useMemo(() => (data?.deck ? computeDeckStats(data.deck, data.cards, data.logs) : null), [data]);

  const buckets = useMemo(() => {
    const b = { new: 0, learning: 0, mastered: 0 };
    for (const c of data?.cards ?? []) b[bucket(c)]++;
    return b;
  }, [data]);

  // Nach Drag & Drop sofort in neuer Reihenfolge zeigen, bis die gespeicherten Daten nachgeladen sind
  const [optimistic, setOptimistic] = useState<string[] | null>(null);
  useEffect(() => setOptimistic(null), [data]);
  const ordered = useMemo(() => {
    const sorted = sortCards(data?.cards ?? []);
    if (!optimistic) return sorted;
    const rank = new Map(optimistic.map((id, i) => [id, i]));
    return [...sorted].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  }, [data, optimistic]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ordered.filter((c) => (filter === 'all' || (filter === 'starred' ? !!c.starred_at : bucket(c) === filter)) && (!q || cardPlainText(c).toLowerCase().includes(q)));
  }, [ordered, filter, search]);
  /** Sortieren nur in der ungefilterten Liste – sonst wäre unklar, wohin eine Karte zwischen ausgeblendeten gehört */
  const sortable = filter === 'all' && !search.trim() && ordered.length > 1;

  const reorder = async (id: string, toIndex: number) => {
    const ids = ordered.map((c) => c.id).filter((x) => x !== id);
    ids.splice(toIndex, 0, id);
    setOptimistic(ids);
    await moveCard(repo, ordered, id, toIndex);
    invalidate();
  };

  // ?card=<id> (aus der Schnellsuche) zeigt direkt die Karte
  const cardParam = params.get('card');
  useEffect(() => {
    if (!cardParam || !data) return;
    setFilter('all');
    setSearch('');
    const sorted = sortCards(data.cards);
    const i = sorted.findIndex((x) => x.id === cardParam);
    if (i >= 0) setPreviewIndex(i);
    params.delete('card');
    setParams(params, { replace: true });
  }, [cardParam, data, params, setParams]);

  if (loading && !data) return null;
  if (!data?.deck || !stats) {
    return (
      <EmptyState title="Deck nicht gefunden" action={<Button onClick={() => navigate('/flashcards')}>Zu den Karteikarten</Button>}>
        Dieses Deck existiert nicht (mehr).
      </EmptyState>
    );
  }
  const { deck } = data;
  const due = stats.reviewDue + stats.learningDue;
  const toStudy = due + stats.newAvailable;
  const total = data.cards.length;

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  return (
    <>
      <div className="mb-4 hidden md:block">
        <Breadcrumbs path={folderPath(data.folders, deck.folder_id)} />
      </div>

      <header className="mb-8">
        <IconPicker
          className="mb-3"
          size="lg"
          value={deck.icon}
          fallback="deck"
          onChange={async (icon) => {
            await repo.updateDeck(deck.id, { icon });
            invalidate();
          }}
        />
        <div className="flex items-start gap-1.5">
          <h1 className="min-w-0 text-[1.875rem] font-semibold leading-tight tracking-[-0.025em]">{deck.title}</h1>
          <StarButton
            starred={!!deck.starred_at}
            onToggle={() => void actions.toggleStar({ kind: 'deck', item: deck })}
            size={20}
            className="mt-0.5 h-9 w-9 rounded-full"
          />
        </div>
        {deck.description && <p className="mt-1.5 max-w-2xl text-[0.9062rem] text-muted">{deck.description}</p>}
        <div className="mt-2 flex flex-wrap gap-x-3 text-[0.8125rem] text-muted">
          <span>{total} {total === 1 ? 'Karte' : 'Karten'}</span>
          <DeadlineBadge deadline={deckDeadline(data.folders, deck)} long />
          {deck.tags.map((t) => (
            <span key={t}>#{t}</span>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button
            size="lg"
            className="w-full justify-center rounded-full px-6 sm:w-auto"
            variant={toStudy > 0 ? 'primary' : 'secondary'}
            disabled={total === 0}
            title={toStudy > 0 ? undefined : 'Für heute erledigt – du kannst trotzdem lernen'}
            onClick={() => navigate(toStudy > 0 ? `/deck/${deck.id}/study` : `/deck/${deck.id}/study?mehr=1`)}
          >
            <Play size={15} className="fill-current" />
            {toStudy > 0 ? `Lernen · ${toStudy}` : 'Trotzdem lernen'}
          </Button>
          {toStudy === 0 && total > 0 && (
            <span className="inline-flex items-center gap-1 px-1 text-[0.8125rem] text-muted">
              <Check size={14} className="text-accent-fg" /> Für heute erledigt
            </span>
          )}
          {/* Smartphone: Hinzufügen · Importieren · Mehr in einer Zeile */}
          <div className="flex w-full min-w-0 items-center gap-2 sm:contents">
          <Button size="lg" className="min-w-0 flex-1 justify-center rounded-full px-3 sm:flex-none sm:px-5" onClick={openNew}>
            <Plus size={16} /> <span className="truncate">Karte<span className="hidden min-[400px]:inline"> hinzufügen</span></span>
          </Button>
          <Button size="lg" className="min-w-0 flex-1 justify-center rounded-full px-3 sm:flex-none sm:px-5" onClick={() => navigate(`/deck/${deck.id}/import`)}>
            <FileInput size={16} /> <span className="truncate">Importieren</span>
          </Button>
          <Menu
            trigger={(p) => (
              <Button {...p} variant="ghost" size="icon" className="h-11 w-11 rounded-full" aria-label="Weitere Aktionen">
                <MoreHorizontal size={18} />
              </Button>
            )}
            items={[
              starItem(!!deck.starred_at, () => void actions.toggleStar({ kind: 'deck', item: deck })),
              { label: 'Deck bearbeiten', icon: <Pencil />, onSelect: () => actions.editDeck(deck) },
              { label: 'Verschieben', icon: <FolderInput />, onSelect: () => actions.move({ kind: 'deck', id: deck.id }) },
              { label: 'Exportieren', icon: <Share />, onSelect: () => actions.exportDeck(deck) },
              { label: 'Deck löschen', icon: <Trash2 />, onSelect: () => void actions.deleteDeck(deck), danger: true },
            ]}
          />
          </div>
        </div>
      </header>

      {/* Fortschritt */}
      {total > 0 && (
        <section className="mb-10 rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[0.9375rem] font-semibold">Dein Fortschritt</h2>
            <span className="text-[0.8125rem] text-muted">
              Heute: {due} fällig · {stats.newAvailable} neu
            </span>
          </div>
          <div className="flex h-2.5 gap-1 overflow-hidden rounded-full">
            {buckets.mastered > 0 && <div className="rounded-full bg-accent-fg" style={{ flexGrow: buckets.mastered }} />}
            {buckets.learning > 0 && <div className="rounded-full bg-accent-fg/35" style={{ flexGrow: buckets.learning }} />}
            {buckets.new > 0 && <div className="rounded-full bg-ink/10" style={{ flexGrow: buckets.new }} />}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <Bucket label="Beherrscht" value={buckets.mastered} dot="bg-accent-fg" />
            <Bucket label="Am Lernen" value={buckets.learning} dot="bg-accent-fg/35" />
            <Bucket label="Noch nicht gelernt" value={buckets.new} dot="bg-ink/15" />
          </div>
        </section>
      )}

      {/* Karten */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[1.0625rem] font-semibold tracking-[-0.015em]">
          Karten <span className="font-normal text-muted">({total})</span>
        </h2>
        {total > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Suchen" className="rounded-full pl-9" />
            </div>
            <SegmentedControl<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'Alle' },
                { value: 'new', label: 'Neu' },
                { value: 'learning', label: 'Lernen' },
                { value: 'mastered', label: 'Beherrscht' },
                ...(data.cards.some((c) => c.starred_at)
                  ? [{ value: 'starred' as const, label: <Star size={13} className="fill-current text-amber-400" />, title: 'Markierte Karten' }]
                  : []),
              ]}
            />
          </div>
        )}
      </div>

      {total === 0 ? (
        <EmptyState
          title="Noch keine Karten"
          action={
            <>
              <Button onClick={() => navigate(`/deck/${deck.id}/import`)}>
                <FileInput size={14} /> Text importieren
              </Button>
              <Button variant="primary" onClick={openNew}>
                <Plus size={14} /> Erste Karte
              </Button>
            </>
          }
        >
          Füge Karten per Copy & Paste aus Excel, Quizlet oder Notizen hinzu – oder erstelle Karten mit Bildern, Formeln und Plots.
        </EmptyState>
      ) : (
        <>
          <SortableList
            items={visible}
            enabled={sortable}
            onMove={(id, to) => void reorder(id, to)}
            renderItem={(c, i) => (
              <CardRow
                index={i + 1}
                card={c}
                onClick={() => setPreviewIndex(i)}
                onStar={() => void actions.toggleStar({ kind: 'card', item: c })}
              />
            )}
          />
          {visible.length === 0 && <p className="py-10 text-center text-[0.8438rem] text-muted">Keine Karten gefunden.</p>}
        </>
      )}

      {total > 0 && (
        <button
          type="button"
          onClick={openNew}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line py-4 text-[0.875rem] text-muted transition-colors hover:border-accent-fg/50 hover:text-accent-fg"
        >
          <Plus size={16} /> Karte hinzufügen
        </button>
      )}

      <CardPreviewModal
        cards={visible}
        index={previewIndex}
        onIndexChange={setPreviewIndex}
        onClose={() => setPreviewIndex(null)}
        onStar={(c) => void actions.toggleStar({ kind: 'card', item: c })}
        onEdit={(c) => {
          setPreviewIndex(null);
          setEditing(c);
          setEditorOpen(true);
        }}
      />
      <CardEditorModal open={editorOpen} onClose={() => setEditorOpen(false)} deckId={deck.id} card={editing} />
    </>
  );
}

function Bucket({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[0.7812rem] text-muted">
        <span className={cn('h-2 w-2 rounded-full', dot)} />
        {label}
      </div>
      <div className="mt-0.5 text-[1.375rem] font-semibold tabular-nums tracking-[-0.02em]">{value}</div>
    </div>
  );
}

function CardRow({ card, index, onClick, onStar }: { card: Card; index: number; onClick: () => void; onStar: () => void }) {
  const kinds = new Set([...sideKinds(card.front_blocks), ...sideKinds(card.back_blocks)]);
  const frontText = sidePlainText(card.front_blocks.filter((b) => b.type === 'text'));
  const backText = sidePlainText(card.back_blocks.filter((b) => b.type === 'text'));
  const s = card.srs_state;
  return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onClick();
          }
        }}
        className="group grid w-full cursor-pointer gap-x-6 gap-y-2 rounded-2xl border border-line bg-card px-5 py-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-ink/15 sm:grid-cols-[minmax(0,1fr)_1px_minmax(0,1.3fr)_auto]"
      >
        <div className="min-w-0 text-[0.9062rem] font-medium leading-relaxed">
          {frontText ? <MathTextRenderer text={frontText} inline /> : <span className="italic text-muted">Medien-Karte</span>}
        </div>
        <div className="hidden bg-line sm:block" />
        <div className="min-w-0 text-[0.875rem] leading-relaxed text-ink/75">
          <div className="line-clamp-3 whitespace-pre-line">
            {backText ? <MathTextRenderer text={backText} inline /> : null}
          </div>
          {(kinds.has('plot') || kinds.has('image')) && (
            <div className="mt-1.5 flex gap-3 text-[0.75rem] text-muted">
              {kinds.has('plot') && (
                <span className="inline-flex items-center gap-1">
                  <ChartSpline size={13} /> Plot
                </span>
              )}
              {kinds.has('image') && (
                <span className="inline-flex items-center gap-1">
                  <ImageIcon size={13} /> Bild
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 text-[0.75rem] text-muted sm:flex-col sm:items-end">
          <span className="flex items-center gap-1 tabular-nums">
            <StarButton subtle starred={!!card.starred_at} onToggle={onStar} size={14} className="-my-1.5 h-7 w-7" />#{index}
          </span>
          {s.state !== 'new' && <span className="whitespace-nowrap">{relativeDue(s.due_date)}</span>}
          <ChevronRight size={15} className="hidden opacity-0 transition-opacity group-hover:opacity-100 sm:block" />
        </div>
      </div>
  );
}
