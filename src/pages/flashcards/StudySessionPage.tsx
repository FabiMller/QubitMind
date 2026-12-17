import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Pencil, Play, X } from 'lucide-react';
import { useRepository } from '../../services/repository/RepositoryProvider';
import type { Card, CardBlock, CardState, Deck, Rating } from '../../types/models';
import { previewIntervals, schedule } from '../../utils/sm2';
import { endOfDay, startOfDay } from '../../utils/date';
import { todayCounts } from '../../utils/deckStats';
import { useKeydown, isTypingTarget } from '../../hooks/useHotkey';
import { PagedCardSide } from '../../components/study/PagedCardSide';
import { CardEditorModal } from '../../components/editor/CardEditorModal';
import { Button } from '../../components/ui/Button';
import { Kbd } from '../../components/ui/Kbd';
import { cn } from '../../utils/cn';
import { sortCards } from '../../utils/cardOrder';

interface QueueItem {
  id: string;
  dueAt: number;
}

type Bucket = 'new' | 'learning' | 'review';

function bucketOf(state: CardState): Bucket {
  if (state === 'new') return 'new';
  if (state === 'review') return 'review';
  return 'learning';
}

const RATINGS: Array<{ rating: Rating; label: string }> = [
  { rating: 1, label: 'Nochmal' },
  { rating: 2, label: 'Schwer' },
  { rating: 3, label: 'Gut' },
  { rating: 4, label: 'Leicht' },
];

/** Verzahnt neue Karten zwischen Wiederholungen (eine neue nach je drei Wiederholungen) */
function interleave(reviews: string[], fresh: string[]): string[] {
  const out: string[] = [];
  let r = 0;
  let n = 0;
  while (r < reviews.length || n < fresh.length) {
    for (let k = 0; k < 3 && r < reviews.length; k++) out.push(reviews[r++]);
    if (n < fresh.length) out.push(fresh[n++]);
  }
  return out;
}

/**
 * Zusatzrunde „Trotzdem lernen“: alle Karten, die nicht schon in der Warteschlange sind –
 * Lernkarten, neue Karten (über dem Tageslimit, in Deck-Reihenfolge) und noch nicht fällige Wiederholungen (nach Fälligkeit).
 */
function extraQueue(all: Iterable<Card>, exclude: Set<string>): QueueItem[] {
  const rest = [...all].filter((c) => !exclude.has(c.id));
  const byDue = (a: Card, b: Card) => a.srs_state.due_date.localeCompare(b.srs_state.due_date);
  const learning = rest.filter((c) => c.srs_state.state === 'learning' || c.srs_state.state === 'relearning').sort(byDue);
  const reviews = rest.filter((c) => c.srs_state.state === 'review').sort(byDue);
  const fresh = sortCards(rest.filter((c) => c.srs_state.state === 'new'));
  return [...learning.map((c) => c.id), ...interleave(reviews.map((c) => c.id), fresh.map((c) => c.id))].map((id) => ({ id, dueAt: 0 }));
}

export function StudySessionPage() {
  const { deckId = '' } = useParams();
  /** ?mehr=1: Deck ist für heute erledigt, trotzdem lernen */
  const [searchParams] = useSearchParams();
  const wantExtra = searchParams.get('mehr') === '1';
  const navigate = useNavigate();
  const { repo, invalidate } = useRepository();

  const [deck, setDeck] = useState<Deck | null>(null);
  const [cards, setCards] = useState<Map<string, Card>>(new Map());
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [hasRevealed, setHasRevealed] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [session, setSession] = useState({ done: 0, correct: 0, startedAt: Date.now() });
  const shownAt = useRef(Date.now());
  const busy = useRef(false);

  /* ---------- Sitzung aufbauen ---------- */
  useEffect(() => {
    let active = true;
    (async () => {
      const [d, all, logs] = await Promise.all([
        repo.getDeck(deckId),
        repo.listCards(deckId),
        repo.listReviewLogs({ since: startOfDay(), deckId }),
      ]);
      if (!active) return;
      if (!d) {
        setLoaded(true);
        return;
      }
      const eod = endOfDay().getTime();
      const { newStudied, reviewsDone } = todayCounts(logs, deckId);
      const byDue = (a: Card, b: Card) => a.srs_state.due_date.localeCompare(b.srs_state.due_date);

      const learning = all
        .filter((c) => (c.srs_state.state === 'learning' || c.srs_state.state === 'relearning') && new Date(c.srs_state.due_date).getTime() <= eod)
        .sort(byDue);
      const reviews = all
        .filter((c) => c.srs_state.state === 'review' && new Date(c.srs_state.due_date).getTime() <= eod)
        .sort(byDue)
        .slice(0, Math.max(0, d.settings.maxReviewsPerDay - reviewsDone));
      // Neue Karten in der Reihenfolge des Decks (Drag & Drop)
      const fresh = sortCards(all.filter((c) => c.srs_state.state === 'new'))
        .slice(0, Math.max(0, d.settings.newCardsPerDay - newStudied));

      const q: QueueItem[] = [
        ...learning.map((c) => ({ id: c.id, dueAt: new Date(c.srs_state.due_date).getTime() })),
        ...interleave(reviews.map((c) => c.id), fresh.map((c) => c.id)).map((id) => ({ id, dueAt: 0 })),
      ];
      setDeck(d);
      setCards(new Map(all.map((c) => [c.id, c])));
      // Nichts fällig, aber ausdrücklich gewünscht → gleich mit der Zusatzrunde beginnen
      setQueue(q.length === 0 && wantExtra ? extraQueue(all, new Set()) : q);
      setLoaded(true);
      shownAt.current = Date.now();
    })();
    return () => {
      active = false;
    };
    // wantExtra nur beim Öffnen auswerten
  }, [repo, deckId]);

  // Uhr für Lernschritte (< 1 Min / 10 Min)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  /* ---------- Aktuelle Karte & Navigation ---------- */
  // Reihenfolge der offenen Karten: fällige in Warteschlangen-Reihenfolge,
  // danach Lernkarten mit Wartezeit (werden bei Bedarf vorgezogen – „learn ahead“)
  const ordered = useMemo<QueueItem[]>(() => {
    const due = queue.filter((q) => q.dueAt <= now);
    const waiting = queue.filter((q) => q.dueAt > now).sort((a, b) => a.dueAt - b.dueAt);
    return [...due, ...waiting];
  }, [queue, now]);

  /** Angezeigte Karte (bleibt stabil, auch wenn sich die Reihenfolge im Hintergrund ändert) */
  const [focusId, setFocusId] = useState<string | null>(null);
  /** Position, an der nach dem Bewerten weitergemacht wird */
  const [fallbackIndex, setFallbackIndex] = useState(0);

  const focusIndex = focusId ? ordered.findIndex((q) => q.id === focusId) : -1;
  const currentIndex = (() => {
    if (!ordered.length) return -1;
    if (focusIndex >= 0) return focusIndex;
    // Nach dem Bewerten an derselben Position weiter – liegt dort keine fällige
    // Karte (nur wartende Lernkarten), wieder von vorn beginnen
    const fb = Math.min(fallbackIndex, ordered.length - 1);
    return ordered[fb].dueAt <= now ? fb : 0;
  })();
  const currentItem = currentIndex >= 0 ? ordered[currentIndex] : null;
  const current = currentItem ? cards.get(currentItem.id) ?? null : null;

  // Aktuelle Karte festhalten
  useEffect(() => {
    if (currentItem && currentItem.id !== focusId) setFocusId(currentItem.id);
  }, [currentItem, focusId]);

  const canPrev = currentIndex > 0;
  const canNext = currentIndex >= 0 && currentIndex < ordered.length - 1;
  /** Karte überspringen (+1) oder zurück (−1), ohne zu bewerten */
  const go = useCallback(
    (delta: -1 | 1) => {
      const target = ordered[currentIndex + delta];
      if (target) setFocusId(target.id);
    },
    [ordered, currentIndex],
  );

  useEffect(() => {
    setRevealed(false);
    setHasRevealed(false);
    shownAt.current = Date.now();
  }, [currentItem?.id, session.done]);

  const counts = useMemo(() => {
    const c = { new: 0, learning: 0, review: 0 };
    for (const q of queue) {
      const card = cards.get(q.id);
      if (card) c[bucketOf(card.srs_state.state)]++;
    }
    return c;
  }, [queue, cards]);

  const previews = useMemo(() => (current ? previewIntervals(current.srs_state) : null), [current]);

  /** Zusatzrunde: alle übrigen Karten des Decks anhängen (Empfehlung „für heute erledigt“ übergehen) */
  const learnMore = useCallback(() => {
    setQueue((q) => [...q, ...extraQueue(cards.values(), new Set(q.map((x) => x.id)))]);
    setFallbackIndex(0);
    setFocusId(null);
    setNow(Date.now());
  }, [cards]);

  /* ---------- Bewerten ---------- */
  const rate = useCallback(
    async (rating: Rating) => {
      if (!current || !hasRevealed || busy.current) return;
      busy.current = true;
      try {
        const nowDate = new Date();
        const prev = current.srs_state;
        const { srs, delayMs } = schedule(prev, rating, nowDate);
        const updated = await repo.updateCard(current.id, { srs_state: srs });
        await repo.addReviewLog({
          card_id: current.id,
          deck_id: current.deck_id,
          rating,
          elapsed_ms: Math.min(5 * 60_000, Date.now() - shownAt.current),
          previous_state: prev.state,
          previous_interval: prev.interval_days,
          new_interval: srs.interval_days,
        });
        setCards((m) => new Map(m).set(updated.id, updated));
        setQueue((q) => {
          const rest = q.filter((x) => x.id !== current.id);
          // Lernschritte (< 1 Tag) in derselben Sitzung erneut abfragen
          if (srs.state === 'learning' || srs.state === 'relearning') {
            rest.push({ id: current.id, dueAt: nowDate.getTime() + delayMs });
          }
          return rest;
        });
        // Nach dem Bewerten an derselben Position weitermachen
        setFallbackIndex(currentIndex);
        setFocusId(null);
        setSession((s) => ({ ...s, done: s.done + 1, correct: s.correct + (rating >= 3 ? 1 : 0) }));
        setNow(Date.now());
        invalidate();
      } finally {
        busy.current = false;
      }
    },
    [current, hasRevealed, repo, invalidate, currentIndex],
  );

  /* ---------- Tastatur ---------- */
  useKeydown(
    (e) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        navigate(`/deck/${deckId}`);
        return;
      }
      if (!current) return;
      if (e.key === ' ' || (e.key === 'Enter' && !hasRevealed)) {
        e.preventDefault();
        setRevealed((r) => !r);
        setHasRevealed(true);
        return;
      }
      if (hasRevealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        void rate(Number(e.key) as Rating);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(-1);
        return;
      }
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setEditorOpen(true);
      }
    },
    !editorOpen,
  );

  const total = session.done + queue.length;
  const progress = total ? session.done / total : 1;

  if (!loaded) return null;

  if (!deck) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Button onClick={() => navigate('/flashcards')}>Deck nicht gefunden – zu den Karteikarten</Button>
      </div>
    );
  }

  const flip = () => {
    setRevealed((r) => !r);
    setHasRevealed(true);
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-app">
      <header className="pt-safe mx-auto mt-4 flex w-full max-w-4xl items-center gap-3 px-4 sm:mt-5 sm:gap-4 sm:px-5">
        <Link
          to={`/deck/${deck.id}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted transition-colors hover:text-ink"
          aria-label="Lernsitzung beenden"
          title="Beenden (Esc)"
        >
          <X size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <span className="truncate text-[0.875rem] font-medium">{deck.title}</span>
            <span className="shrink-0 text-[0.8125rem] tabular-nums text-muted">
              {Math.min(session.done + (current ? 1 : 0), total)} / {total}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink/[0.07]">
            <div className="h-full rounded-full bg-accent-fg transition-[width] duration-500 ease-out" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      </header>

      {current ? (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center px-4 pb-6 pt-5 sm:px-5 sm:pb-10 sm:pt-8">
          <div className="mb-4 flex gap-4 text-[0.7812rem] text-muted">
            <span><span className="font-medium tabular-nums text-ink">{counts.new}</span> neu</span>
            <span><span className="font-medium tabular-nums text-ink">{counts.learning}</span> am Lernen</span>
            <span><span className="font-medium tabular-nums text-ink">{counts.review}</span> Wiederholung</span>
          </div>

          {/* Flip-Karte mit Pfeilen zum Überspringen / Zurück */}
          <div className="flex w-full items-center gap-3 lg:gap-5">
          <NavArrow dir="prev" disabled={!canPrev} onClick={() => go(-1)} className="hidden sm:flex" />
          <div key={`${current.id}-${session.done}`} className="min-w-0 flex-1 animate-fade-in [perspective:2000px]">
            <div
              role="button"
              tabIndex={-1}
              aria-label={revealed ? 'Karte umdrehen (Vorderseite zeigen)' : 'Karte umdrehen (Antwort zeigen)'}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('[data-no-flip], button, a, input, textarea')) return;
                flip();
              }}
              className={cn(
                'relative grid cursor-pointer grid-cols-[minmax(0,1fr)] transition-transform duration-500 [transform-style:preserve-3d] [transition-timing-function:cubic-bezier(0.3,0.7,0.2,1)]',
                revealed && '[transform:rotateY(180deg)]',
              )}
            >
              <CardFace label="Vorderseite" hidden={revealed} blocks={current.front_blocks} onEdit={() => setEditorOpen(true)} />
              <CardFace label="Rückseite" hidden={!revealed} back blocks={current.back_blocks} onEdit={() => setEditorOpen(true)} />
            </div>
          </div>
          <NavArrow dir="next" disabled={!canNext} onClick={() => go(1)} className="hidden sm:flex" />
          </div>

          {/* Smartphone: Pfeile unter der Karte */}
          <div className="mt-3 flex items-center justify-center gap-5 sm:hidden">
            <NavArrow dir="prev" disabled={!canPrev} onClick={() => go(-1)} />
            <span className="min-w-[4.5rem] text-center text-[0.8125rem] tabular-nums text-muted">
              {currentIndex + 1} von {ordered.length}
            </span>
            <NavArrow dir="next" disabled={!canNext} onClick={() => go(1)} />
          </div>

          <div className="pb-safe sticky bottom-0 -mx-4 mt-6 w-[calc(100%+2rem)] max-w-2xl bg-app px-4 pt-3 sm:static sm:mx-0 sm:mt-8 sm:w-full sm:bg-transparent sm:p-0">
            {!hasRevealed ? (
              <div className="flex flex-col items-center gap-3">
                <Button variant="primary" size="lg" className="min-w-[13.75rem] justify-center rounded-full" onClick={flip}>
                  Antwort zeigen
                </Button>
                <p className="text-[0.7812rem] text-muted">
                  <span className="touch:hidden">
                    Karte anklicken oder <Kbd>Space</Kbd> drücken · <Kbd>←</Kbd> <Kbd>→</Kbd> überspringen
                  </span>
                  <span className="hidden touch:inline">Tippe auf die Karte, um sie umzudrehen</span>
                </p>
              </div>
            ) : (
              <div className="animate-fade-in">
                <p className="mb-3 text-center text-[0.8125rem] text-muted">Wie gut wusstest du es?</p>
                <div className="grid grid-cols-4 gap-1.5 pb-3 sm:gap-2 sm:pb-0">
                  {RATINGS.map(({ rating, label }) => (
                    <button
                      key={rating}
                      type="button"
                      onClick={() => rate(rating)}
                      className={cn(
                        'flex flex-col items-center gap-0.5 rounded-2xl border px-1 py-3 transition-all active:scale-[0.97] sm:px-3 sm:hover:-translate-y-px',
                        rating === 1 && 'border-danger/25 bg-danger/[0.05] hover:border-danger/50',
                        rating === 2 && 'border-line bg-card hover:border-ink/25',
                        rating === 3 && 'border-accent-fg/25 bg-accent/30 hover:border-accent-fg/60',
                        rating === 4 && 'border-accent-fg/40 bg-accent hover:border-accent-fg',
                      )}
                    >
                      <span
                        className={cn(
                          'text-[0.9062rem] font-semibold',
                          rating === 1 && 'text-danger',
                          rating === 3 && 'text-accent-fg',
                          rating === 4 && 'text-accent-ink',
                        )}
                      >
                        {label}
                      </span>
                      <span className={cn('text-[0.75rem] tabular-nums', rating === 4 ? 'text-accent-ink/70' : 'text-muted')}>
                        {previews?.[rating].label}
                        <span className="hidden font-mono sm:inline"> · {rating}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
      ) : (
        <SessionComplete
          done={session.done}
          correct={session.correct}
          minutes={(Date.now() - session.startedAt) / 60000}
          onBack={() => navigate(`/deck/${deck.id}`)}
          onHome={() => navigate('/flashcards')}
          onMore={cards.size > 0 ? learnMore : undefined}
        />
      )}

      <CardEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        deckId={deck.id}
        card={current}
        onSaved={(c) => setCards((m) => new Map(m).set(c.id, c))}
        onDeleted={(id) => setQueue((q) => q.filter((x) => x.id !== id))}
      />
    </div>
  );
}

export function NavArrow({
  dir,
  disabled,
  onClick,
  className,
}: {
  dir: 'prev' | 'next';
  disabled: boolean;
  onClick: () => void;
  className?: string;
}) {
  const Icon = dir === 'prev' ? ChevronLeft : ChevronRight;
  const label = dir === 'prev' ? 'Vorherige Karte (←)' : 'Karte überspringen (→)';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink/80 transition-all',
        'hover:border-ink/25 hover:text-ink active:scale-95 disabled:pointer-events-none disabled:opacity-30',
        className,
      )}
    >
      <Icon size={20} />
    </button>
  );
}

function isShortText(blocks: CardBlock[]): boolean {
  return Boolean(
    blocks.length === 1 && blocks[0].type === 'text' && blocks[0].content.length < 90 && !blocks[0].content.includes('\n'),
  );
}

export function CardFace({
  label,
  hidden,
  back,
  onEdit,
  blocks,
}: {
  label: string;
  hidden: boolean;
  back?: boolean;
  onEdit: () => void;
  blocks: CardBlock[];
}) {
  const centered = isShortText(blocks);
  return (
    <div
      aria-hidden={hidden}
      className={cn(
        // Feste Höhe: Was nicht passt, wird auf Slides verteilt (PagedCardSide)
        'flex h-[clamp(17rem,calc(100dvh-20rem),34rem)] flex-col rounded-3xl border border-line bg-card px-5 pb-5 pt-4 sm:px-8 sm:pb-6 sm:pt-5 shadow-[0_2px_4px_rgba(0,0,0,0.03),0_24px_48px_-24px_rgba(0,0,0,0.18)] [backface-visibility:hidden] [grid-area:1/1] sm:px-14',
        back && '[transform:rotateY(180deg)]',
        hidden && 'pointer-events-none',
      )}
    >
      <div className="mb-4 flex items-center justify-between">
        <span className="text-[0.7812rem] font-medium text-muted">{label}</span>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.75rem] text-muted hover:bg-ink/[0.05] hover:text-ink"
          title="Karte bearbeiten (E)"
        >
          <Pencil size={12} /> Bearbeiten
        </button>
      </div>
      <PagedCardSide
        blocks={blocks}
        centered={centered}
        className={cn(
          '[&_.card-content]:text-[1.0625rem] sm:[&_.card-content]:text-[1.1875rem]',
          centered && '[&_.card-content]:text-[1.375rem] sm:[&_.card-content]:text-[1.625rem] [&_.card-content]:font-medium [&_.card-content]:tracking-[-0.01em]',
        )}
      />
    </div>
  );
}

export function SessionComplete({
  done,
  correct,
  minutes,
  onBack,
  onHome,
  doneText = 'Alle fälligen Karten dieses Decks sind für heute erledigt.',
  emptyText = 'In diesem Deck ist heute nichts mehr zu tun.',
  backLabel = 'Zurück zum Deck',
  homeLabel = 'Zu den Karteikarten',
  onMore,
}: {
  done: number;
  correct: number;
  minutes: number;
  onBack: () => void;
  onHome: () => void;
  doneText?: string;
  emptyText?: string;
  backLabel?: string;
  homeLabel?: string;
  /** „Trotzdem lernen“ – „für heute erledigt“ ist nur eine Empfehlung */
  onMore?: () => void;
}) {
  useKeydown((e) => {
    if (e.key === 'Enter') onBack();
  });
  return (
    <main className="flex flex-1 items-center justify-center px-4 pb-24">
      <div className="w-full max-w-md animate-fade-in text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-ink">
          <Check size={26} />
        </div>
        <h1 className="text-[1.375rem] font-semibold tracking-[-0.02em]">
          {done > 0 ? 'Sitzung abgeschlossen' : 'Nichts fällig'}
        </h1>
        <p className="mt-1.5 text-[0.8438rem] text-muted">
          {done > 0 ? doneText : emptyText}
        </p>
        {done > 0 && (
          <dl className="mt-8 grid grid-cols-3 overflow-hidden rounded-2xl border border-line bg-card">
            <div className="px-4 py-3">
              <dt className="text-[0.6875rem] text-muted">Bewertungen</dt>
              <dd className="font-mono text-[1.125rem] tabular-nums">{done}</dd>
            </div>
            <div className="border-x border-line px-4 py-3">
              <dt className="text-[0.6875rem] text-muted">Erfolgsquote</dt>
              <dd className="font-mono text-[1.125rem] tabular-nums">{Math.round((correct / done) * 100)}%</dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[0.6875rem] text-muted">Dauer</dt>
              <dd className="font-mono text-[1.125rem] tabular-nums">{Math.max(1, Math.round(minutes))} Min</dd>
            </div>
          </dl>
        )}
        <div className="mt-8 flex justify-center gap-2">
          <Button variant="ghost" onClick={onHome}>
            {homeLabel}
          </Button>
          <Button variant="primary" onClick={onBack}>
            {backLabel} <Kbd className="border-accent-ink/30 bg-transparent text-accent-ink/80">↵</Kbd>
          </Button>
        </div>
        {onMore && (
          <div className="mt-6 border-t border-line pt-5">
            <p className="text-[0.78rem] text-muted">
              Für heute ist das die Empfehlung – du kannst trotzdem direkt weiterlernen.
            </p>
            <Button className="mt-3 rounded-full" onClick={onMore}>
              <Play size={12} className="fill-current" /> Trotzdem lernen
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
