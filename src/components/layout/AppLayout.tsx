import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BarChart3, ChevronLeft, Home, Layers, Library, Search, Settings } from 'lucide-react';
import { Avatar } from '../account/Avatar';
import { useProfile } from '../../services/account/useProfile';
import { Sidebar } from './Sidebar';
import { Logo } from './Logo';
import { CommandPalette } from './CommandPalette';
import { AppBarProvider, useAppBarConfig } from './AppBarContext';
import { WorkspaceSwitcher, useWorkspace } from './WorkspaceSwitcher';
import { SPACE_NAV } from './spaceNav';
import { isTypingTarget, useKeydown } from '../../hooks/useHotkey';
import { useSidebarHoverExpand } from '../../services/settings/sidebarPrefs';
import { cn } from '../../utils/cn';

export function AppLayout() {
  return (
    <AppBarProvider>
      <Shell />
    </AppBarProvider>
  );
}

const SIDEBAR_KEY = 'qubitmind:sidebar-collapsed';
const SIDEBAR_EASE = 'ease-[cubic-bezier(0.32,0.72,0,1)]';

const TABS = [
  { to: '/', label: 'Übersicht', icon: Home, match: (p: string) => p === '/' },
  { to: '/flashcards', label: 'Karteikarten', icon: Layers, match: (p: string) => p.startsWith('/flashcards') },
  { to: '/library', label: 'Bibliothek', icon: Library, match: (p: string) => /^\/(library|folder|deck)/.test(p) },
  { to: '/stats', label: 'Statistik', icon: BarChart3, match: (p: string) => p.startsWith('/stats') },
];

function Shell() {
  const [searchOpen, setSearchOpen] = useState(false);
  // Desktop-Seitenleiste einklappbar (nur Symbole), gemerkt
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === '1');
  const toggleSidebar = () =>
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1');
      return !c;
    });
  // Einstellung „Sidebar beim Hovern öffnen“: eingeklappte Leiste klappt beim Darüberfahren als Overlay auf
  const hoverExpand = useSidebarHoverExpand();
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<number>();
  const schedulePeek = (open: boolean) => {
    window.clearTimeout(peekTimer.current);
    // kurz verzögert: kein Aufklappen beim bloßen Durchfahren, kein Zuklappen beim kurzen Verlassen
    peekTimer.current = window.setTimeout(() => setPeek(open), open ? 120 : 250);
  };
  const peeking = collapsed && hoverExpand && peek;
  useEffect(() => {
    if (!collapsed || !hoverExpand) setPeek(false);
  }, [collapsed, hoverExpand]);
  useEffect(() => () => window.clearTimeout(peekTimer.current), []);

  // Breit = ausgeklappt oder per Hover geöffnet; die Breite gleitet (Hero-Übergang in Sidebar)
  const sidebarWide = !collapsed || peeking;
  const location = useLocation();
  const { title, back } = useAppBarConfig();
  const wide = location.pathname.endsWith('/import');
  // Volle Höhe: Inhalt füllt das Fenster bis unten, mit gleichem Abstand unten wie seitlich (z. B. TimeBox-Kalender im TimeSpace)
  const bleed = location.pathname === '/timebox';
  const workspace = useWorkspace();
  const { displayName } = useProfile();
  // Mobile Tab-Leiste: StudySpace fest, andere Spaces aus spaceNav.ts (ab 2 Tabs)
  const tabs = workspace === 'flashcards' ? TABS : SPACE_NAV[workspace] ?? [];
  const showTabs = tabs.length > 1;

  useKeydown((e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setSearchOpen((o) => !o);
    }
    // ⌘/Ctrl+B: Seitenleiste ein-/ausklappen (nicht beim Tippen, dort ist es z. B. „fett“)
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b' && !isTypingTarget(e.target)) {
      e.preventDefault();
      toggleSidebar();
    }
  });

  return (
    <div className="flex min-h-[100dvh]">
      {/* Desktop: Seitenleiste */}
      <aside
        className={cn(
          'sticky top-0 z-40 hidden h-[100dvh] shrink-0 transition-[width] duration-300 motion-reduce:transition-none md:block',
          SIDEBAR_EASE,
          collapsed ? 'w-16' : 'w-[17rem]',
        )}
        onPointerEnter={(e) => e.pointerType === 'mouse' && collapsed && hoverExpand && schedulePeek(true)}
        onPointerLeave={() => collapsed && hoverExpand && schedulePeek(false)}
      >
        {/* Sichtbare Leiste: gleitet zwischen schmal und breit; beim Hovern liegt sie als Overlay über dem Inhalt */}
        <div
          className={cn(
            'absolute inset-y-0 left-0 overflow-hidden border-r border-line bg-card transition-[width,box-shadow] duration-300 motion-reduce:transition-none',
            SIDEBAR_EASE,
            sidebarWide ? 'w-[17rem]' : 'w-16',
            peeking ? 'shadow-[8px_0_32px_-12px_rgba(0,0,0,0.45)]' : 'shadow-none',
          )}
        >
          <Sidebar
            onOpenSearch={() => setSearchOpen(true)}
            collapsed={!sidebarWide}
            peek={peeking}
            onToggleCollapsed={() => {
              setPeek(false);
              toggleSidebar();
            }}
          />
        </div>
      </aside>

      <div className={cn('flex min-w-0 flex-1 flex-col', bleed && 'h-[100dvh]')}>
        {/* Smartphone: App-Bar */}
        <header className="pt-safe sticky top-0 z-30 border-b border-line bg-card md:hidden">
          <div className="flex h-14 items-center gap-1 px-2">
            {back ? (
              <Link to={back} className="flex h-11 w-11 items-center justify-center rounded-full text-ink active:bg-ink/[0.06]" aria-label="Zurück">
                <ChevronLeft size={24} />
              </Link>
            ) : (
              <Link to="/" className="flex h-11 w-11 items-center justify-center" aria-label="Startseite">
                <Logo size={28} />
              </Link>
            )}
            {back || title ? (
              <h1 className="min-w-0 flex-1 truncate px-1 text-[1.0625rem] font-semibold tracking-[-0.01em]">{title}</h1>
            ) : (
              // Startseiten der Bereiche: Bereichs-Umschalter statt Titel
              <div className="min-w-0 flex-1">
                <WorkspaceSwitcher />
              </div>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-full text-ink/80 active:bg-ink/[0.06]"
              aria-label="Suchen"
            >
              <Search size={21} />
            </button>
            {/* Einstellungen und Account getrennt – in allen Spaces */}
            <Link to="/settings" className="flex h-11 w-11 items-center justify-center rounded-full text-ink/80 active:bg-ink/[0.06]" aria-label="Einstellungen">
              <Settings size={21} />
            </Link>
            <Link to="/account" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-ink/[0.06]" aria-label="Account">
              <Avatar name={displayName} size={30} />
            </Link>
          </div>
        </header>

        <main
          className={cn(
            'min-w-0 flex-1 md:pb-0',
            showTabs ? 'pb-[calc(5rem+env(safe-area-inset-bottom))]' : 'pb-safe',
            bleed && 'flex min-h-0 flex-col overflow-hidden',
          )}
        >
          {bleed ? (
            // Unten gleicher Abstand wie an den Seiten (px-4/6/10 ↔ pb-4/6/10)
            <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-4 pb-4 pt-5 sm:px-6 sm:pb-6 md:px-10 md:pb-10 md:pt-12">
              <Outlet />
            </div>
          ) : (
            <div className={cn('mx-auto px-4 py-5 sm:px-6 md:px-10 md:py-12', wide ? 'max-w-7xl' : 'max-w-6xl')}>
              <Outlet />
            </div>
          )}
        </main>

        {/* Smartphone: Tab-Leiste des aktiven Space */}
        {showTabs && (
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card md:hidden" aria-label="Hauptnavigation">
          <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
            {tabs.map(({ to, label, icon: Icon, match }) => {
              const active = match(location.pathname);
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors',
                    active ? 'text-accent-fg' : 'text-muted',
                  )}
                >
                  <span className={cn('flex h-7 w-14 items-center justify-center rounded-full transition-colors', active && 'bg-accent text-accent-ink')}>
                    <Icon size={20} strokeWidth={active ? 2.3 : 2} />
                  </span>
                  {label}
                </NavLink>
              );
            })}
          </div>
        </nav>
        )}
      </div>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
