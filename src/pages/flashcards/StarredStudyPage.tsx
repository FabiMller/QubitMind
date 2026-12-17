import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RotateCcw, ThumbsUp, X } from 'lucide-react';
import { useRepository } from '../../services/repository/RepositoryProvider';
import type { Card, Deck } from '../../types/models';
import { loadStudyPlan, type StarredStudyMode } from '../../utils/starredStudy';
import { useKeydown, isTypingTarget } from '../../hooks/useHotkey';
import { CardEditorModal } from '../../components/editor/CardEditorModal';
import { EntityIcon } from '../../components/icons/EntityIcon';
import { Button } from '../../components/ui/Button';
import { Kbd } from '../../components/ui/Kbd';
import { cn } from '../../utils/cn';
import { CardFace, NavArrow, SessionComplete } from './StudySessionPage';

/** Nach „Nochmal“ kommt die Karte so viele Karten später wieder */
const AGAIN_GAP = 4;

/**
 * „Markierte lernen“ (/study/starred): freies Üben der im Dialog gewählten Karten.
 * Bewertungen ändern weder Lernplan noch Statistik – „Nochmal“ stellt die Karte nur in dieser Sitzung hinten an.
 */
export function StarredStudyPage() {
  const navigate = useNavigate();
  const { repo, invalidate } = useRepository();

  const [mode, setMode] = useState<StarredStudyMode>('cards');
  const [cards, setCards] = useState<Map<string, Card>>(new Map());
  const [decks, setDecks] = useState<Map<string, Deck>>(new Map());
  const [queue, setQueue] = useState<string[]>([]);
  const [pos, setPos] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [hasRevealed, setHasRevealed] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [session, setSession] = useState({ done: 0, correct: 0, startedAt: Date.now() });
  /** Karten, die in dieser Sitzung schon einmal gewusst wurden (für den Fortschritt) */
  const [finished, setFinished] = useState(0);

  useEffect(() => {
    let active = true;
    const plan = loadStudyPlan();
    if (!plan) {
      navigate('/flashcards', { replace: true });
      return;
    }
    (async () => {
      const [all, allDecks] = await Promise.all([repo.listCards(), repo.listDecks()]);
      if (!active) return;
      const byId = new Map(all.map((c) => [c.id, c]));
      // Inzwischen gelöschte Karten fallen weg
      setQueue(plan.cardIds.filter((id) => byId.has(id)));
      setCards(byId);
      setDecks(new Map(allDecks.map((d) => [d.id, d])));
      setMode(plan.mode);
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, [repo, navigate]);

  const index = Math.min(pos, queue.length - 1);
  const current = index >= 0 ? cards.get(queue[index]) ?? null : null;
  const deck = current ? decks.get(current.deck_id) ?? null : null;

  useEffect(() => {
    setRevealed(false);
    setHasRevealed(false);
  }, [current?.id, session.done]);

  const go = useCallback((delta: -1 | 1) => setPos((p) => Math.max(0, Math.min(queue.length - 1, Math.min(p, queue.length - 1) + delta))), [queue.length]);

  const flip = () => {
    setRevealed((r) => !r);
    setHasRevealed(true);
  };

  /** Nur in dieser Sitzung: „Nochmal“ → später erneut, „Gewusst“ → erledigt. Kein Einfluss auf den Lernplan. */
  const answer = useCallback(
    (knew: boolean) => {
      if (!current || !hasRevealed) return;
      setQueue((q) => {
        const rest = q.filter((_, i) => i !== index);
        if (!knew) rest.splice(Math.min(rest.length, index + AGAIN_GAP), 0, current.id);
        return rest;
      });
      if (knew) setFinished((n) => n + 1);
      setSession((s) => ({ ...s, done: s.done + 1, correct: s.correct + (knew ? 1 : 0) }));
    },
    [current, hasRevealed, index],
  );

  useKeydown(
    (e) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        navigate('/flashcards');
        return;
      }
      if (!current) return;
      if (e.key === ' ' || (e.key === 'Enter' && !hasRevealed)) {
        e.preventDefault();
        flip();
      } else if (hasRevealed && e.key === '1') {
        e.preventDefault();
        answer(false);
      } else if (hasRevealed && e.key === '2') {
        e.preventDefault();
        answer(true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(-1);
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setEditorOpen(true);
      }
    },
    !editorOpen,
  );

  if (!loaded) return null;

  const total = finished + queue.length;
  const progress = total ? finished / total : 1;
  const title = mode === 'decks' ? 'Markierte Decks' : 'Markierte Karten';

  return (
    <div className="flex min-h-[100dvh] flex-col bg-app">
      <header className="pt-safe mx-auto mt-4 flex w-full max-w-4xl items-center gap-3 px-4 sm:mt-5 sm:gap-4 sm:px-5">
        <Link
          to="/flashcards"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted transition-colors hover:text-ink"
          aria-label="Lernsitzung beenden"
          title="Beenden (Esc)"
        >
          <X size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <span className="truncate text-[0.875rem] font-medium">{title}</span>
            <span className="shrink-0 text-[0.8125rem] tabular-nums text-muted">
              {Math.min(finished + (current ? 1 : 0), total)} / {total}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink/[0.07]">
            <div className="h-full rounded-full bg-accent-fg transition-[width] duration-500 ease-out" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      </header>

      {current ? (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center px-4 pb-6 pt-5 sm:px-5 sm:pb-10 sm:pt-8">
          <div className="mb-4 flex min-w-0 max-w-full items-center gap-1.5 text-[0.7812rem] text-muted">
            {deck && (
              <>
                <EntityIcon icon={deck.icon} fallback="deck" size={13} className="shrink-0" />
                <span className="truncate">{deck.title}</span>
                <span aria-hidden>·</span>
              </>
            )}
            <span className="shrink-0">Üben – ohne Einfluss auf den Lernplan</span>
          </div>

          <div className="flex w-full items-center gap-3 lg:gap-5">
            <NavArrow dir="prev" disabled={index <= 0} onClick={() => go(-1)} className="hidden sm:flex" />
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
            <NavArrow dir="next" disabled={index >= queue.length - 1} onClick={() => go(1)} className="hidden sm:flex" />
          </div>

          <div className="mt-3 flex items-center justify-center gap-5 sm:hidden">
            <NavArrow dir="prev" disabled={index <= 0} onClick={() => go(-1)} />
            <span className="min-w-[4.5rem] text-center text-[0.8125rem] tabular-nums text-muted">
              {index + 1} von {queue.length}
            </span>
            <NavArrow dir="next" disabled={index >= queue.length - 1} onClick={() => go(1)} />
          </div>

          <div className="pb-safe sticky bottom-0 -mx-4 mt-6 w-[calc(100%+2rem)] max-w-md bg-app px-4 pt-3 sm:static sm:mx-0 sm:mt-8 sm:w-full sm:bg-transparent sm:p-0">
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
                <p className="mb-3 text-center text-[0.8125rem] text-muted">Wusstest du es?</p>
                <div className="grid grid-cols-2 gap-2 pb-3 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => answer(false)}
                    className="flex flex-col items-center gap-0.5 rounded-2xl border border-danger/25 bg-danger/[0.05] px-3 py-3 transition-all hover:border-danger/50 active:scale-[0.97] sm:hover:-translate-y-px"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[0.9062rem] font-semibold text-danger">
                      <RotateCcw size={14} /> Nochmal
                    </span>
                    <span className="text-[0.75rem] text-muted">
                      kommt gleich wieder<span className="hidden font-mono sm:inline"> · 1</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => answer(true)}
                    className="flex flex-col items-center gap-0.5 rounded-2xl border border-accent-fg/40 bg-accent px-3 py-3 transition-all hover:border-accent-fg active:scale-[0.97] sm:hover:-translate-y-px"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[0.9062rem] font-semibold text-accent-ink">
                      <ThumbsUp size={14} /> Gewusst
                    </span>
                    <span className="text-[0.75rem] text-accent-ink/70">
                      erledigt<span className="hidden font-mono sm:inline"> · 2</span>
                    </span>
                  </button>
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
          onBack={() => navigate('/flashcards')}
          onHome={() => navigate('/')}
          doneText="Alle ausgewählten Karten geübt. Dein Lernplan ist unverändert."
          emptyText="Keine der ausgewählten Karten ist mehr vorhanden."
          backLabel="Zu den Karteikarten"
          homeLabel="Zur Übersicht"
        />
      )}

      {current && (
        <CardEditorModal
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          deckId={current.deck_id}
          card={current}
          onSaved={(c) => {
            setCards((m) => new Map(m).set(c.id, c));
            invalidate();
          }}
          onDeleted={(id) => setQueue((q) => q.filter((x) => x !== id))}
        />
      )}
    </div>
  );
}
