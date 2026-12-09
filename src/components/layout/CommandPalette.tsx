import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, CornerDownLeft, Home, Layers, Search, StickyNote } from 'lucide-react';
import { EntityIcon } from '../icons/EntityIcon';
import { pathLabel } from '../../utils/folderTree';
import { useRepoQuery } from '../../services/repository/RepositoryProvider';
import { cardPlainText, cardTitle, sidePlainText } from '../../utils/cardText';
import { Modal } from '../ui/Modal';
import { Kbd } from '../ui/Kbd';
import { cn } from '../../utils/cn';
import { MathTextRenderer } from '../study/MathTextRenderer';

interface Result {
  id: string;
  kind: 'folder' | 'deck' | 'card' | 'action';
  title: string;
  subtitle?: string;
  icon: ReactNode;
  to: string;
  math?: boolean;
}

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function matches(haystack: string, terms: string[]) {
  const h = normalize(haystack);
  return terms.every((t) => h.includes(t));
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const { data } = useRepoQuery(async (repo) => {
    if (!open) return null;
    const [folders, decks, cards] = await Promise.all([repo.listFolders(), repo.listDecks(), repo.listCards()]);
    return { folders, decks, cards };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
    }
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
    const actions: Result[] = [
      { id: 'a-home', kind: 'action', title: 'Übersicht', icon: <Home size={14} />, to: '/' },
      { id: 'a-flashcards', kind: 'action', title: 'Karteikarten', icon: <Layers size={14} />, to: '/flashcards' },
      { id: 'a-stats', kind: 'action', title: 'Statistiken', icon: <BarChart3 size={14} />, to: '/stats' },
    ];
    if (!data) return terms.length ? [] : actions;
    const deckTitle = new Map(data.decks.map((d) => [d.id, d.title]));

    const decks: Result[] = data.decks
      .filter((d) => !terms.length || matches(`${d.title} ${d.description} ${d.tags.join(' ')}`, terms))
      .map((d) => ({
        id: d.id,
        kind: 'deck',
        title: d.title,
        subtitle: [pathLabel(data.folders, d.folder_id), d.tags.map((t) => `#${t}`).join(' ')].filter(Boolean).join(' · ') || undefined,
        icon: <EntityIcon icon={d.icon} fallback="deck" size={14} />,
        to: `/deck/${d.id}`,
      }));

    const folders: Result[] = data.folders
      .filter((f) => !terms.length || matches(f.name, terms))
      .map((f) => ({
        id: f.id,
        kind: 'folder',
        title: f.name,
        subtitle: f.parent_id ? pathLabel(data.folders, f.parent_id) : 'Bibliothek',
        icon: <EntityIcon icon={f.icon} fallback="folder" size={14} />,
        to: `/folder/${f.id}`,
      }));

    if (!terms.length) return [...folders, ...decks, ...actions];

    const cards: Result[] = data.cards
      .filter((c) => matches(cardPlainText(c), terms))
      .slice(0, 40)
      .map((c) => ({
        id: c.id,
        kind: 'card',
        title: cardTitle(c),
        subtitle: `${deckTitle.get(c.deck_id) ?? ''} · ${sidePlainText(c.back_blocks).slice(0, 80)}`,
        icon: <StickyNote size={14} />,
        to: `/deck/${c.deck_id}?card=${c.id}`,
        math: true,
      }));

    return [...folders, ...decks, ...cards, ...actions.filter((a) => matches(a.title, terms))];
  }, [data, query]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const go = (r: Result | undefined) => {
    if (!r) return;
    navigate(r.to);
    onClose();
  };

  let lastKind: Result['kind'] | null = null;
  const groupLabel: Record<Result['kind'], string> = { folder: 'Ordner', deck: 'Decks', card: 'Karten', action: 'Navigation' };

  return (
    <Modal open={open} onClose={onClose} align="top" hideClose className="max-w-xl">
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <Search size={15} className="text-muted" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              go(results[active]);
            }
          }}
          placeholder="Ordner, Decks, Karten, #tags durchsuchen …"
          className="h-12 flex-1 bg-transparent text-[0.9062rem] outline-none placeholder:text-muted/70"
        />
        <Kbd>Esc</Kbd>
      </div>
      <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-1.5 scrollbar-thin">
        {results.length === 0 && <p className="px-3 py-8 text-center text-[0.8125rem] text-muted">Keine Treffer für „{query}“</p>}
        {results.map((r, idx) => {
          const header = r.kind !== lastKind ? groupLabel[r.kind] : null;
          lastKind = r.kind;
          return (
            <div key={`${r.kind}-${r.id}`}>
              {header && <div className="px-2.5 pb-1 pt-2.5 text-[0.6562rem] font-medium uppercase tracking-[0.08em] text-muted">{header}</div>}
              <button
                type="button"
                data-idx={idx}
                onMouseMove={() => setActive(idx)}
                onClick={() => go(r)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left',
                  idx === active ? 'bg-ink/[0.06]' : '',
                )}
              >
                <span className="text-muted">{r.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.8438rem]">
                    {r.math ? <MathTextRenderer text={r.title} inline /> : r.title}
                  </span>
                  {r.subtitle && <span className="block truncate text-[0.75rem] text-muted">{r.subtitle}</span>}
                </span>
                {idx === active && <CornerDownLeft size={13} className="text-muted" />}
              </button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
