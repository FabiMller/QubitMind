import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BarChart3, ChevronRight, FolderPlus, Home, Layers, Library, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Star, type LucideIcon } from 'lucide-react';
import { DeadlineBadge } from '../library/Deadline';
import { EntityIcon } from '../icons/EntityIcon';
import { useLibrary } from '../../hooks/useDeckOverview';
import type { DeckStats } from '../../utils/deckStats';
import { folderPath, type FolderNode } from '../../utils/folderTree';
import type { Deck } from '../../types/models';
import { cn } from '../../utils/cn';
import { Kbd, modKey } from '../ui/Kbd';
import { Menu } from '../ui/Menu';
import { Logo } from './Logo';
import { Avatar } from '../account/Avatar';
import { useProfile } from '../../services/account/useProfile';
import { WorkspaceSwitcher, useWorkspace } from './WorkspaceSwitcher';
import { SPACE_NAV } from './spaceNav';
import { getDragItem, hasDragItem, setDragItem, useLibraryActions } from '../library/LibraryActions';

const OPEN_KEY = 'qubitmind:tree-open';

function readOpen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

const navItem = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex h-9 items-center gap-3 overflow-hidden rounded-lg px-3 text-[0.875rem] transition-colors',
    isActive ? 'bg-accent font-medium text-accent-ink' : 'text-ink/75 hover:bg-ink/[0.04] hover:text-ink',
  );

interface Props {
  onOpenSearch: () => void;
  /** Eingeklappt: schmale Leiste nur mit Symbolen */
  collapsed?: boolean;
  /** Eingeklappt, aber per Hover vorübergehend aufgeklappt */
  peek?: boolean;
  onToggleCollapsed?: () => void;
}

/** Hauptnavigation des StudySpace (in der eingeklappten Leiste als Symbole) */
type NavEntry = { to: string; label: string; icon: LucideIcon; match: (p: string) => boolean };

/** StudySpace: allgemeine Einträge ganz oben (gelten für den ganzen Space) */
const STUDY_NAV: NavEntry[] = [{ to: '/', label: 'Übersicht', icon: Home, match: (p) => p === '/' }];

/**
 * StudySpace: Lern-Bereiche als eigene Tabs (Karteikarten ist einer davon). Jeder Bereich hat eine eigene
 * Startseite (`to`) und aufklappbare Unterseiten. Neuer Bereich → Eintrag hier + Routen in App.tsx
 * (+ Karte auf der Übersicht, StudyOverviewPage). `library: true` zeigt zusätzlich den Ordner-/Deck-Baum.
 */
const STUDY_AREAS: Array<{
  id: string;
  label: string;
  icon: LucideIcon;
  to: string;
  /** Gehört die Route zu diesem Bereich (Startseite oder Unterseite)? */
  within: (p: string) => boolean;
  children: NavEntry[];
  library?: boolean;
}> = [
  {
    id: 'flashcards',
    label: 'Karteikarten',
    icon: Layers,
    to: '/flashcards',
    within: (p) => /^\/(flashcards|library|folder|deck|stats)(\/|$)/.test(p),
    children: [
      { to: '/library', label: 'Bibliothek', icon: Library, match: (p) => /^\/(library|folder|deck)/.test(p) },
      { to: '/stats', label: 'Statistiken', icon: BarChart3, match: (p) => p.startsWith('/stats') },
    ],
    library: true,
  },
];

const SECTIONS_KEY = 'qubitmind:sidebar-sections-closed';
function readClosedSections(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Seitenleiste – eine einzige Struktur für aus- und eingeklappt (Hero-Übergang):
 * Symbole stehen in beiden Zuständen an derselben Stelle (Mitte bei x ≈ 32 px), Markierungen schrumpfen mit der
 * Breite, Texte blenden weich aus. Breite & Animation steuert AppLayout.
 */
export function Sidebar({ onOpenSearch, collapsed = false, peek = false, onToggleCollapsed }: Props) {
  const { data } = useLibrary();
  const actions = useLibraryActions();
  const location = useLocation();
  const [open, setOpen] = useState<Set<string>>(readOpen);
  const [rootDrop, setRootDrop] = useState(false);
  const workspace = useWorkspace();

  const persist = (next: Set<string>) => {
    setOpen(next);
    localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
  };
  const toggle = (id: string) => {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    persist(next);
  };

  // Pfad zur aktuellen Seite automatisch aufklappen
  const activeFolderId = useMemo(() => {
    if (!data) return null;
    const m = /^\/(folder|deck)\/([^/]+)/.exec(location.pathname);
    if (!m) return null;
    if (m[1] === 'folder') return m[2];
    return data.decks.find((d) => d.deck.id === m[2])?.deck.folder_id ?? null;
  }, [location.pathname, data]);

  useEffect(() => {
    if (!data || !activeFolderId) return;
    const path = folderPath(data.folders, activeFolderId);
    const isFolderPage = location.pathname.startsWith('/folder/');
    const ids = (isFolderPage ? path.slice(0, -1) : path).map((f) => f.id);
    if (ids.some((id) => !open.has(id))) persist(new Set([...open, ...ids]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFolderId, data]);

  const study = workspace === 'flashcards';
  const nav = study ? STUDY_NAV : SPACE_NAV[workspace] ?? [];

  // Bereiche des StudySpace auf-/zuklappen (gemerkt)
  const [closedSections, setClosedSections] = useState<Set<string>>(readClosedSections);
  const toggleSection = (id: string) => {
    const next = new Set(closedSections);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setClosedSections(next);
    localStorage.setItem(SECTIONS_KEY, JSON.stringify([...next]));
  };

  const navLink = ({ to, label, icon: Icon, match }: NavEntry) => (
    // Aktiv nach match() – so bleibt z. B. „Journal“ auch auf /journal/:id markiert
    <NavLink key={to} to={to} end title={collapsed ? label : undefined} className={() => navItem({ isActive: match(location.pathname) })}>
      <Icon size={17} className="shrink-0" />
      <Label hidden={collapsed}>{label}</Label>
    </NavLink>
  );

  const libraryTree = (
    <>
      <div
        className={cn('mt-2 flex items-center justify-between rounded-lg py-0.5 pl-3 pr-1 transition-colors', rootDrop && 'bg-accent/40')}
        onDragOver={(e) => {
          if (!hasDragItem(e)) return;
          e.preventDefault();
          setRootDrop(true);
        }}
        onDragLeave={() => setRootDrop(false)}
        onDrop={(e) => {
          setRootDrop(false);
          const item = getDragItem(e);
          if (item) void actions.moveTo(item, null);
        }}
      >
        <span className="whitespace-nowrap text-[0.75rem] text-muted">Ordner & Decks</span>
        <Menu
          trigger={(p) => (
            <button {...p} type="button" className="rounded-md p-1 text-muted hover:bg-ink/[0.06] hover:text-ink" aria-label="Neuer Ordner oder neues Deck">
              <Plus size={15} />
            </button>
          )}
          items={[
            { label: 'Neuer Ordner', icon: <FolderPlus />, onSelect: () => actions.newFolder(null) },
            { label: 'Neues Deck', icon: <Layers />, onSelect: () => actions.newDeck(null) },
          ]}
        />
      </div>
      {data && (
        <div className="pb-2">
          {data.tree.roots.map((n) => (
            <TreeFolder key={n.folder.id} node={n} depth={0} open={open} toggle={toggle} stats={data.statsById} />
          ))}
          {data.tree.rootDecks.map((d) => (
            <TreeDeck key={d.id} deck={d} depth={0} stats={data.statsById.get(d.id)} />
          ))}
          {data.tree.roots.length === 0 && data.tree.rootDecks.length === 0 && (
            <p className="px-3 py-2 text-[0.8125rem] text-muted">Noch leer – lege einen Ordner oder ein Deck an.</p>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="flex h-full flex-col">
      {/* Marke: Logo bleibt stehen, Name & Space-Wechsel blenden aus */}
      <div className="flex h-16 shrink-0 items-center gap-2 pl-5 pr-3">
        <Logo size={26} />
        <div className={cn('flex min-w-0 flex-1 items-center gap-2', fade(collapsed))} {...inert(collapsed)}>
          <span className="whitespace-nowrap text-[1rem] font-semibold tracking-[-0.02em]">QubitMind</span>
          <WorkspaceSwitcher size="sm" className="ml-auto" />
        </div>
      </div>

      {/* Eingeklappt: Space-Wechsel als Symbol (klappt in der Höhe weich auf/zu) */}
      <div
        className={cn(
          'grid shrink-0 px-3 transition-[grid-template-rows,opacity] duration-300',
          EASE,
          collapsed ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
        {...inert(!collapsed)}
      >
        <div className="overflow-hidden">
          <div className="pb-2">
            <WorkspaceSwitcher iconOnly />
          </div>
        </div>
      </div>

      {study && (
        <div className="shrink-0 px-3">
          <button
            type="button"
            onClick={onOpenSearch}
            title={collapsed ? `Suchen (${modKey} K)` : undefined}
            aria-label="Suchen"
            className="flex h-9 w-full items-center gap-2.5 overflow-hidden rounded-lg bg-ink/[0.04] px-3 text-[0.8438rem] text-muted transition-colors hover:bg-ink/[0.07] hover:text-ink"
          >
            <Search size={15} className="shrink-0" />
            <span className={cn('flex min-w-0 flex-1 items-center', fade(collapsed))}>
              <span className="flex-1 whitespace-nowrap text-left">Suchen</span>
              <span className="flex gap-0.5">
                <Kbd>{modKey}</Kbd>
                <Kbd>K</Kbd>
              </span>
            </span>
          </button>
        </div>
      )}

      <nav className={cn('shrink-0 space-y-0.5 px-3', study ? 'mt-4' : 'mt-2')}>{nav.map(navLink)}</nav>

      {study ? (
        // Lern-Bereiche: eigener Scrollbereich. Eingeklappt bleibt nur das Symbol des Bereichs (markiert, wenn man darin ist)
        <div className="mt-0.5 min-h-0 flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden px-3 pb-3 scrollbar-thin">
          {STUDY_AREAS.map((area) => {
            const isOpen = !collapsed && !closedSections.has(area.id);
            const inArea = area.within(location.pathname);
            const onStart = location.pathname === area.to;
            return (
              <div key={area.id}>
                <div className="relative">
                  <NavLink
                    to={area.to}
                    end
                    title={collapsed ? area.label : undefined}
                    className={() => cn(navItem({ isActive: collapsed ? inArea : onStart }), !collapsed && 'pr-9', inArea && !onStart && 'text-ink')}
                  >
                    <area.icon size={17} className="shrink-0" />
                    <Label hidden={collapsed}>{area.label}</Label>
                  </NavLink>
                  <button
                    type="button"
                    onClick={() => toggleSection(area.id)}
                    aria-expanded={isOpen}
                    aria-label={isOpen ? `${area.label} zuklappen` : `${area.label} aufklappen`}
                    className={cn(
                      'absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md',
                      onStart ? 'text-accent-ink/70 hover:bg-black/10' : 'text-muted hover:bg-ink/[0.06] hover:text-ink',
                      fade(collapsed),
                    )}
                    {...inert(collapsed)}
                  >
                    <ChevronRight size={14} className={cn('transition-transform duration-200', isOpen && 'rotate-90')} />
                  </button>
                </div>

                {/* Unterseiten: eingerückt mit Führungslinie, klappen in der Höhe weich auf/zu */}
                <div className={cn('grid transition-[grid-template-rows] duration-300', EASE, isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                  <div className={cn('min-h-0 overflow-hidden', fade(!isOpen))} {...inert(!isOpen)}>
                    <div className="ml-[1.3125rem] mt-0.5 w-[13.6875rem] space-y-0.5 border-l border-line pl-2">
                      {area.children.map(navLink)}
                      {area.library && libraryTree}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex-1" />
      )}

      <SidebarFooter collapsed={collapsed} peek={peek} onToggle={onToggleCollapsed} />
    </div>
  );
}

const EASE = 'ease-[cubic-bezier(0.32,0.72,0,1)]';

/** Texte: beim Ausklappen leicht verzögert einblenden, beim Einklappen schnell ausblenden */
const fade = (hidden: boolean) =>
  cn('transition-opacity', hidden ? 'pointer-events-none opacity-0 duration-100' : 'opacity-100 delay-100 duration-200');

/** Ausgeblendete Bereiche sind weder klick- noch per Tab erreichbar */
const inert = (on: boolean) => (on ? ({ inert: '' } as Record<string, string>) : {});

function Label({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  return <span className={cn('min-w-0 truncate whitespace-nowrap', fade(hidden))}>{children}</span>;
}

/** Unten (alle Spaces): Ein-/Ausklappen; darunter Account mit Einstellungen (ausgeklappt daneben, eingeklappt darüber) */
function SidebarFooter({ collapsed, peek, onToggle }: { collapsed: boolean; peek: boolean; onToggle?: () => void }) {
  const { displayName } = useProfile();
  const toggleLabel = peek ? 'Seitenleiste fixieren' : collapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen';
  const ToggleIcon = peek || collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="shrink-0 space-y-0.5 border-t border-line px-3 py-3">
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={toggleLabel}
          title={`${toggleLabel} (${modKey} B)`}
          className={navItem({ isActive: false }) + ' w-full text-muted'}
        >
          <ToggleIcon size={17} className="shrink-0" />
          <Label hidden={collapsed}>{peek ? 'Offen lassen' : 'Einklappen'}</Label>
        </button>
      )}
      {/* Einstellungen + Account: ausgeklappt nebeneinander, eingeklappt Zahnrad über dem Avatar – gleitet weich */}
      <div className={cn('relative transition-[height] duration-300 motion-reduce:transition-none', EASE, collapsed ? 'h-[84px]' : 'h-[42px]')}>
        <NavLink
          to="/account"
          title={collapsed ? displayName : undefined}
          style={{ right: collapsed ? 0 : 44 }}
          className={({ isActive }) =>
            cn(
              'absolute bottom-0 left-0 flex h-[42px] items-center gap-3 overflow-hidden rounded-lg pl-[5px] pr-2 transition-[right,background-color] duration-300 motion-reduce:transition-none',
              EASE,
              isActive ? 'bg-ink/[0.06]' : 'hover:bg-ink/[0.04]',
            )
          }
        >
          <Avatar name={displayName} size={30} />
          <span className={cn('min-w-0 flex-1', fade(collapsed))}>
            <span className="block truncate whitespace-nowrap text-[0.8438rem] font-medium text-ink">{displayName}</span>
            <span className="block whitespace-nowrap text-[0.75rem] text-muted">Account</span>
          </span>
        </NavLink>
        <NavLink
          to="/settings"
          aria-label="Einstellungen"
          title="Einstellungen"
          style={{ left: collapsed ? 0 : 'calc(100% - 40px)', top: collapsed ? 0 : 1 }}
          className={({ isActive }) =>
            cn(
              'absolute flex h-10 w-10 items-center justify-center rounded-lg transition-[left,top,background-color,color] duration-300 motion-reduce:transition-none',
              EASE,
              isActive ? 'bg-ink/[0.06] text-ink' : 'text-muted hover:bg-ink/[0.04] hover:text-ink',
            )
          }
        >
          <Settings size={18} />
        </NavLink>
      </div>
    </div>
  );
}

function indent(depth: number) {
  return { paddingLeft: 6 + depth * 14 };
}

function TreeFolder({
  node,
  depth,
  open,
  toggle,
  stats,
}: {
  node: FolderNode;
  depth: number;
  open: Set<string>;
  toggle: (id: string) => void;
  stats: Map<string, DeckStats>;
}) {
  const actions = useLibraryActions();
  const [over, setOver] = useState(false);
  const isOpen = open.has(node.folder.id);
  const empty = node.children.length === 0 && node.decks.length === 0;

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    const item = getDragItem(e);
    if (!item || (item.kind === 'folder' && item.id === node.folder.id)) return;
    const ok = await actions.moveTo(item, node.folder.id);
    if (ok && !isOpen) toggle(node.folder.id);
  };

  return (
    <div>
      <div
        draggable
        onDragStart={(e) => setDragItem(e, { kind: 'folder', id: node.folder.id })}
        onDragOver={(e) => {
          if (!hasDragItem(e)) return;
          e.preventDefault();
          e.stopPropagation();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn('group flex items-center rounded-lg', over && 'bg-accent/40 ring-1 ring-accent-fg/40')}
        style={indent(depth)}
      >
        <button
          type="button"
          onClick={() => toggle(node.folder.id)}
          className={cn('rounded p-0.5 text-muted hover:text-ink', empty && 'invisible')}
          aria-label={isOpen ? 'Zuklappen' : 'Aufklappen'}
        >
          <ChevronRight size={14} className={cn('transition-transform', isOpen && 'rotate-90')} />
        </button>
        <NavLink
          to={`/folder/${node.folder.id}`}
          className={({ isActive }) =>
            cn(
              'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg pl-1 pr-2 text-[0.8438rem] transition-colors',
              isActive ? 'bg-accent font-medium text-accent-ink' : 'text-ink/80 hover:bg-ink/[0.04] hover:text-ink',
            )
          }
        >
          <EntityIcon icon={node.folder.icon} fallback={isOpen ? 'folder-open' : 'folder'} size={16} className={cn('shrink-0', !node.folder.icon && 'opacity-70')} />
          <span className="truncate">{node.folder.name}</span>
          {node.folder.starred_at && <Star size={11} className="shrink-0 fill-amber-400 text-amber-400" aria-label="Markiert" />}
          {node.folder.deadline && <DeadlineBadge iconOnly deadline={{ date: node.folder.deadline }} className="shrink-0" />}
        </NavLink>
      </div>
      {isOpen && (
        <div>
          {node.children.map((c) => (
            <TreeFolder key={c.folder.id} node={c} depth={depth + 1} open={open} toggle={toggle} stats={stats} />
          ))}
          {node.decks.map((d) => (
            <TreeDeck key={d.id} deck={d} depth={depth + 1} stats={stats.get(d.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

function TreeDeck({ deck, depth, stats }: { deck: Deck; depth: number; stats?: DeckStats }) {
  const due = stats ? stats.reviewDue + stats.learningDue + stats.newAvailable : 0;
  return (
    <div style={indent(depth)} className="flex items-center">
      <span className="w-[1.375rem] shrink-0" />
      <NavLink
        to={`/deck/${deck.id}`}
        draggable
        onDragStart={(e) => setDragItem(e, { kind: 'deck', id: deck.id })}
        className={({ isActive }) =>
          cn(
            'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg pl-1 pr-2 text-[0.8438rem] transition-colors',
            isActive ? 'bg-accent font-medium text-accent-ink' : 'text-ink/80 hover:bg-ink/[0.04] hover:text-ink',
          )
        }
      >
        <EntityIcon icon={deck.icon} fallback="deck" size={15} className={cn('shrink-0', !deck.icon && 'opacity-60')} />
        <span className="min-w-0 flex-1 truncate">{deck.title}</span>
        {deck.starred_at && <Star size={11} className="shrink-0 fill-amber-400 text-amber-400" aria-label="Markiert" />}
        {deck.deadline && <DeadlineBadge iconOnly deadline={{ date: deck.deadline }} className="shrink-0" />}
        {due > 0 && (
          <span className="rounded-full bg-accent px-1.5 text-[0.6875rem] font-medium tabular-nums text-accent-ink">{due}</span>
        )}
      </NavLink>
    </div>
  );
}
