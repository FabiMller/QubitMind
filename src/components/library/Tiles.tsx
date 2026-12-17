import { useState, type DragEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FolderInput, MoreHorizontal, Pencil, Play, Share, Star, StarOff, Trash2 } from 'lucide-react';
import { StarButton } from './StarButton';
import { DeadlineBadge } from './Deadline';
import type { EffectiveDeadline } from '../../utils/deadline';
import type { Deck } from '../../types/models';
import type { DeckStats } from '../../utils/deckStats';
import { countDeep, type FolderNode } from '../../utils/folderTree';
import { EntityIcon } from '../icons/EntityIcon';
import { cn } from '../../utils/cn';
import { Menu } from '../ui/Menu';
import { Button } from '../ui/Button';
import { getDragItem, hasDragItem, setDragItem, useLibraryActions } from './LibraryActions';

const tileBase =
  'group relative rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:-translate-y-px hover:border-ink/15 hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.18)]';

function MoreButton(p: { onClick: () => void; 'aria-expanded': boolean }) {
  return (
    <button
      {...p}
      type="button"
      className="rounded-lg p-1.5 text-muted opacity-0 transition-opacity hover:bg-ink/[0.06] hover:text-ink focus:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 touch:opacity-100"
      aria-label="Weitere Aktionen"
    >
      <MoreHorizontal size={16} />
    </button>
  );
}

/** Menüeintrag „Markieren“ / „Markierung entfernen“ */
export function starItem(starred: boolean, onSelect: () => void) {
  return { label: starred ? 'Markierung entfernen' : 'Markieren', icon: starred ? <StarOff /> : <Star />, onSelect };
}

export function FolderTile({ node, deadline }: { node: FolderNode; deadline?: EffectiveDeadline | null }) {
  const actions = useLibraryActions();
  const [over, setOver] = useState(false);
  const { decks, folders } = countDeep(node);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const item = getDragItem(e);
    if (item && !(item.kind === 'folder' && item.id === node.folder.id)) void actions.moveTo(item, node.folder.id);
  };

  return (
    <div
      draggable
      onDragStart={(e) => setDragItem(e, { kind: 'folder', id: node.folder.id })}
      onDragOver={(e) => {
        if (!hasDragItem(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(tileBase, over && 'border-accent-fg ring-2 ring-accent/50')}
    >
      <Link to={`/folder/${node.folder.id}`} className="flex items-center gap-3.5 p-4 pr-20">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink/[0.05] text-ink/70">
          <EntityIcon icon={node.folder.icon} fallback="folder" size={20} />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[0.9375rem] font-semibold tracking-[-0.01em]">{node.folder.name}</div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-[0.8125rem] text-muted">
            <span>
              {decks} {decks === 1 ? 'Deck' : 'Decks'}
              {folders > 0 && ` · ${folders} ${folders === 1 ? 'Ordner' : 'Ordner'}`}
            </span>
            <DeadlineBadge deadline={deadline} />
          </div>
        </div>
      </Link>
      <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center">
        <StarButton subtle starred={!!node.folder.starred_at} onToggle={() => void actions.toggleStar({ kind: 'folder', item: node.folder })} />
        <Menu
          trigger={MoreButton}
          items={[
            starItem(!!node.folder.starred_at, () => void actions.toggleStar({ kind: 'folder', item: node.folder })),
            { label: 'Bearbeiten', icon: <Pencil />, onSelect: () => actions.renameFolder(node.folder) },
            { label: 'Verschieben', icon: <FolderInput />, onSelect: () => actions.move({ kind: 'folder', id: node.folder.id }) },
            { label: 'Exportieren', icon: <Share />, onSelect: () => actions.exportFolder(node.folder) },
            { label: 'Löschen', icon: <Trash2 />, onSelect: () => actions.deleteFolder(node.folder), danger: true },
          ]}
        />
      </div>
    </div>
  );
}

export function DeckTile({ deck, stats, deadline }: { deck: Deck; stats?: DeckStats; deadline?: EffectiveDeadline | null }) {
  const actions = useLibraryActions();
  const navigate = useNavigate();
  const toStudy = stats ? stats.reviewDue + stats.learningDue + stats.newAvailable : 0;
  const mastery = Math.round((stats?.mastery ?? 0) * 100);

  return (
    <div draggable onDragStart={(e) => setDragItem(e, { kind: 'deck', id: deck.id })} className={cn(tileBase, 'flex flex-col')}>
      <Link to={`/deck/${deck.id}`} className="flex-1 p-5 pb-4">
        <div className="flex items-start gap-3.5 pr-16">
          <div
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
              deck.icon ? 'bg-ink/[0.05] text-ink/70' : 'bg-accent text-accent-ink',
            )}
          >
            <EntityIcon icon={deck.icon} fallback="deck" size={20} />
          </div>
          <div className="min-w-0">
            <div className="line-clamp-2 text-[0.9375rem] font-semibold leading-snug tracking-[-0.01em]">{deck.title}</div>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 text-[0.8125rem] text-muted">
              <span>
                {stats?.total ?? 0} {stats?.total === 1 ? 'Karte' : 'Karten'}
              </span>
              <DeadlineBadge deadline={deadline} />
            </div>
          </div>
        </div>
      </Link>
      <div className="absolute right-3 top-3 flex items-center">
        <StarButton subtle starred={!!deck.starred_at} onToggle={() => void actions.toggleStar({ kind: 'deck', item: deck })} />
        <Menu
          trigger={MoreButton}
          items={[
            starItem(!!deck.starred_at, () => void actions.toggleStar({ kind: 'deck', item: deck })),
            { label: 'Bearbeiten', icon: <Pencil />, onSelect: () => actions.editDeck(deck) },
            { label: 'Verschieben', icon: <FolderInput />, onSelect: () => actions.move({ kind: 'deck', id: deck.id }) },
            { label: 'Exportieren', icon: <Share />, onSelect: () => actions.exportDeck(deck) },
            { label: 'Löschen', icon: <Trash2 />, onSelect: () => void actions.deleteDeck(deck), danger: true },
          ]}
        />
      </div>
      <div className="flex items-center gap-3 px-5 pb-4">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex justify-between text-[0.75rem] text-muted">
            <span>Beherrscht</span>
            <span className="tabular-nums">{mastery}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
            <div className="h-full rounded-full bg-accent-fg transition-[width]" style={{ width: `${mastery}%` }} />
          </div>
        </div>
        {toStudy > 0 && (
          <Button size="sm" variant="primary" className="rounded-full" onClick={() => navigate(`/deck/${deck.id}/study`)}>
            <Play size={12} className="fill-current" /> {toStudy}
          </Button>
        )}
        {toStudy === 0 && (stats?.total ?? 0) > 0 && (
          <Button
            size="sm"
            variant="ghost"
            className="rounded-full text-muted"
            title="Für heute erledigt – trotzdem lernen"
            aria-label={`${deck.title}: für heute erledigt – trotzdem lernen`}
            onClick={() => navigate(`/deck/${deck.id}/study?mehr=1`)}
          >
            <Play size={12} /> Üben
          </Button>
        )}
      </div>
    </div>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

export function SectionTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 mt-10 flex items-center justify-between first:mt-0">
      <h2 className="text-[1.0625rem] font-semibold tracking-[-0.015em]">{children}</h2>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
