import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, Eye, EyeOff, Layers, Minus, Play, Star } from 'lucide-react';
import type { Library } from '../../hooks/useDeckOverview';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Toggle } from '../ui/Field';
import { EntityIcon } from '../icons/EntityIcon';
import { MathTextRenderer } from './MathTextRenderer';
import { sidePlainText } from '../../utils/cardText';
import { cn } from '../../utils/cn';
import {
  candidates,
  folderFilterOptions,
  ROOT_KEY,
  saveStudyPlan,
  shuffle,
  starredDecks,
  type StarredStudyMode,
  type StudyCandidate,
} from '../../utils/starredStudy';

const cardsLabel = (n: number) => `${n} ${n === 1 ? 'Karte' : 'Karten'}`;

/**
 * „Markierte lernen“ – Schritt 1: Modus (Decks gemischt / nur markierte Karten + Ordnerfilter),
 * Schritt 2: Kartenauswahl – Karten lassen sich für diese Sitzung deaktivieren (der Stern bleibt).
 */
export function StarredStudyDialog({ open, onClose, data }: { open: boolean; onClose: () => void; data: Library }) {
  return (
    <Modal open={open} onClose={onClose} title="Markierte lernen" className="sm:max-w-xl">
      {/* Bei jedem Öffnen frisch beginnen */}
      {open && <DialogBody data={data} onClose={onClose} />}
    </Modal>
  );
}

function DialogBody({ data, onClose }: { data: Library; onClose: () => void }) {
  const navigate = useNavigate();
  const deckList = useMemo(() => starredDecks(data), [data]);
  const deckCardCount = useMemo(() => candidates(data, 'decks').length, [data]);
  const folderOptions = useMemo(() => folderFilterOptions(data), [data]);
  const starredCardCount = folderOptions.reduce((a, o) => a + o.own, 0);

  const [step, setStep] = useState<'mode' | 'cards'>('mode');
  const [mode, setMode] = useState<StarredStudyMode>(deckCardCount > 0 || starredCardCount === 0 ? 'decks' : 'cards');
  /** Gewählte Ordner (bzw. ROOT_KEY) im Modus „nur markierte Karten“ – anfangs alle */
  const [folderKeys, setFolderKeys] = useState<Set<string>>(() => new Set(folderOptions.flatMap((o) => (o.own ? [o.key] : []))));
  /** Für diese Sitzung deaktivierte Karten */
  const [disabled, setDisabled] = useState<Set<string>>(new Set());
  const [random, setRandom] = useState(true);

  const list = useMemo(() => candidates(data, mode, mode === 'cards' ? folderKeys : undefined), [data, mode, folderKeys]);
  const active = list.filter((c) => !disabled.has(c.card.id));

  const toggleFolder = (subtree: string[]) =>
    setFolderKeys((prev) => {
      const next = new Set(prev);
      const all = subtree.every((k) => next.has(k));
      for (const k of subtree) if (all) next.delete(k);
      else next.add(k);
      return next;
    });

  const setCardsDisabled = (ids: string[], off: boolean) =>
    setDisabled((prev) => {
      const next = new Set(prev);
      for (const id of ids) if (off) next.add(id);
      else next.delete(id);
      return next;
    });

  const start = () => {
    const ids = active.map((c) => c.card.id);
    // „Decks gemischt“ immer gemischt, sonst nach Wunsch
    saveStudyPlan({ mode, cardIds: mode === 'decks' || random ? shuffle(ids) : ids });
    onClose();
    navigate('/study/starred');
  };

  if (step === 'mode') {
    const cardsAvailable = list.length;
    return (
      <>
        <div className="space-y-3 px-6 pb-5 pt-3">
          <p className="text-[0.8125rem] text-muted">Freies Üben: Alle ausgewählten Karten werden abgefragt – der Lernplan bleibt unverändert.</p>

          <ModeOption
            selected={mode === 'decks'}
            disabled={!deckList.length}
            onSelect={() => setMode('decks')}
            icon={<Layers size={17} />}
            title="Markierte Decks gemischt"
            description={
              deckList.length
                ? `${deckList.length} ${deckList.length === 1 ? 'Deck' : 'Decks'} (inkl. Decks in markierten Ordnern) · ${cardsLabel(deckCardCount)}`
                : 'Keine markierten Decks oder Ordner'
            }
          >
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {deckList.map((d) => (
                <li key={d.id} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-ink/[0.05] px-2.5 py-1 text-[0.75rem]">
                  <EntityIcon icon={d.icon} fallback="deck" size={12} className="shrink-0 text-ink/70" />
                  <span className="truncate">{d.title}</span>
                </li>
              ))}
            </ul>
          </ModeOption>

          <ModeOption
            selected={mode === 'cards'}
            disabled={!starredCardCount}
            onSelect={() => setMode('cards')}
            icon={<Star size={17} />}
            title="Nur markierte Karten"
            description={starredCardCount ? `${cardsLabel(starredCardCount)} mit Stern` : 'Keine markierten Karten'}
          >
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[0.75rem] font-medium text-ink/80">Aus diesen Ordnern</span>
                <button
                  type="button"
                  className="text-[0.75rem] text-muted hover:text-ink hover:underline"
                  onClick={() =>
                    setFolderKeys(
                      folderOptions.every((o) => o.subtree.every((k) => folderKeys.has(k)))
                        ? new Set()
                        : new Set(folderOptions.flatMap((o) => o.subtree)),
                    )
                  }
                >
                  {folderOptions.every((o) => o.subtree.every((k) => folderKeys.has(k))) ? 'Keine' : 'Alle'}
                </button>
              </div>
              <ul className="overflow-hidden rounded-xl border border-line">
                {folderOptions.map((o) => {
                  const selected = o.subtree.filter((k) => folderKeys.has(k)).length;
                  const state = selected === 0 ? 'off' : selected === o.subtree.length ? 'on' : 'partial';
                  const total = data.decks
                    .filter((d) => o.subtree.includes(d.deck.folder_id ?? ROOT_KEY))
                    .reduce((a, d) => a + d.cards.filter((c) => c.starred_at).length, 0);
                  return (
                    <li key={o.key} className="border-b border-line last:border-b-0">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={state === 'on' ? true : state === 'partial' ? 'mixed' : false}
                        onClick={() => toggleFolder(o.subtree)}
                        className="flex w-full items-center gap-2.5 py-2 pr-3 text-left text-[0.8125rem] hover:bg-ink/[0.03]"
                        style={{ paddingLeft: `${0.75 + o.depth * 1.125}rem` }}
                      >
                        <CheckBox state={state} />
                        {o.node ? (
                          <EntityIcon icon={o.node.folder.icon} fallback="folder" size={14} className="shrink-0 text-ink/70" />
                        ) : (
                          <Layers size={14} className="shrink-0 text-ink/70" />
                        )}
                        <span className="min-w-0 flex-1 truncate">{o.name}</span>
                        <span className="shrink-0 text-[0.75rem] tabular-nums text-muted">{total}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </ModeOption>
        </div>
        <Footer>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" disabled={!cardsAvailable} onClick={() => setStep('cards')}>
            Weiter · {cardsLabel(cardsAvailable)}
          </Button>
        </Footer>
      </>
    );
  }

  /* ---------- Schritt 2: Kartenauswahl ---------- */
  const groups: Array<{ deckId: string; items: StudyCandidate[] }> = [];
  for (const c of list) {
    const last = groups[groups.length - 1];
    if (last?.deckId === c.deck.id) last.items.push(c);
    else groups.push({ deckId: c.deck.id, items: [c] });
  }

  return (
    <>
      <div className="px-6 pb-4 pt-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.8125rem] text-muted">
            <span className="font-medium tabular-nums text-ink">{active.length}</span> von {list.length} aktiv – deaktivierte Karten werden in dieser Sitzung
            übersprungen, ihr Stern bleibt.
          </p>
          {disabled.size > 0 && (
            <button type="button" className="text-[0.75rem] text-muted hover:text-ink hover:underline" onClick={() => setDisabled(new Set())}>
              Alle aktivieren
            </button>
          )}
        </div>
        <div className="space-y-4">
          {groups.map(({ deckId, items }) => {
            const deck = items[0].deck;
            const ids = items.map((i) => i.card.id);
            const allOff = ids.every((id) => disabled.has(id));
            return (
              <section key={deckId}>
                <div className="mb-1.5 flex items-center gap-2">
                  <EntityIcon icon={deck.icon} fallback="deck" size={14} className="shrink-0 text-ink/70" />
                  <h3 className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold">{deck.title}</h3>
                  <button
                    type="button"
                    className="shrink-0 text-[0.75rem] text-muted hover:text-ink hover:underline"
                    onClick={() => setCardsDisabled(ids, !allOff)}
                  >
                    {allOff ? 'Deck aktivieren' : 'Deck deaktivieren'}
                  </button>
                </div>
                <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                  {items.map(({ card }) => {
                    const off = disabled.has(card.id);
                    const front = sidePlainText(card.front_blocks.filter((b) => b.type === 'text'));
                    return (
                      <li key={card.id} className={cn('flex items-center gap-2 py-1.5 pl-3 pr-1.5 transition-opacity', off && 'bg-ink/[0.02]')}>
                        {card.starred_at ? (
                          <Star size={12} className="shrink-0 fill-amber-400 text-amber-400" aria-label="Markiert" />
                        ) : (
                          <span className="w-3 shrink-0" />
                        )}
                        <span className={cn('min-w-0 flex-1 truncate text-[0.8125rem]', off && 'text-muted line-through opacity-60')}>
                          {front ? <MathTextRenderer text={front} inline /> : <span className="italic text-muted">Medien-Karte</span>}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCardsDisabled([card.id], !off)}
                          aria-pressed={off}
                          title={off ? 'Für diese Sitzung aktivieren' : 'Für diese Sitzung deaktivieren'}
                          className={cn(
                            'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[0.75rem] transition-colors hover:bg-ink/[0.06]',
                            off ? 'text-ink' : 'text-muted hover:text-ink',
                          )}
                        >
                          {off ? <EyeOff size={14} /> : <Eye size={14} />}
                          <span className="hidden sm:inline">{off ? 'Deaktiviert' : 'Aktiv'}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
      <Footer>
        {mode === 'cards' && <Toggle checked={random} onChange={setRandom} label="Zufällige Reihenfolge" className="mr-auto" />}
        <Button variant="ghost" onClick={() => setStep('mode')}>
          <ChevronLeft size={14} /> Zurück
        </Button>
        <Button variant="primary" disabled={!active.length} onClick={start}>
          <Play size={12} className="fill-current" /> Lernen · {cardsLabel(active.length)}
        </Button>
      </Footer>
    </>
  );
}

/** Fußzeile innerhalb des scrollenden Inhalts, klebt unten (Modal-Footer kennt den Schritt nicht) */
function Footer({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-card px-4 py-3 sm:px-6 sm:py-4">{children}</div>
  );
}

function ModeOption({
  selected,
  disabled,
  onSelect,
  icon,
  title,
  description,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border transition-colors',
        selected ? 'border-accent-fg/50 bg-accent/[0.12]' : 'border-line',
        disabled && 'opacity-50',
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        disabled={disabled}
        onClick={onSelect}
        className="flex w-full items-center gap-3 p-3.5 text-left disabled:cursor-not-allowed"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink/[0.05] text-ink/80">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.875rem] font-medium">{title}</span>
          <span className="block text-[0.75rem] text-muted">{description}</span>
        </span>
        <span
          className={cn(
            'flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full border',
            selected ? 'border-accent-fg bg-accent-fg' : 'border-line',
          )}
        >
          {selected && <span className="h-1.5 w-1.5 rounded-full bg-card" />}
        </span>
      </button>
      {selected && !disabled && children && <div className="px-3.5 pb-3.5">{children}</div>}
    </div>
  );
}

function CheckBox({ state }: { state: 'on' | 'off' | 'partial' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
        state === 'off' ? 'border-line bg-app' : 'border-accent-fg bg-accent-fg text-card',
      )}
    >
      {state === 'on' && <Check size={11} strokeWidth={3} />}
      {state === 'partial' && <Minus size={11} strokeWidth={3} />}
    </span>
  );
}
