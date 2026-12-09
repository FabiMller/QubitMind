import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Brain, ChevronDown, Layers, Repeat, Timer, Users } from 'lucide-react';
import { Menu } from '../ui/Menu';
import { useHiddenSpaces } from '../../services/settings/spaceVisibility';
import { cn } from '../../utils/cn';

/**
 * Spaces = eigenständige Bereiche der App, jeweils mit eigenem Ordner unter src/pages/.
 * Die IDs (und Routen) sind intern und bleiben stabil – sie stecken in gespeicherten Einstellungen
 * (zuletzt genutzter Space, ausgeblendete Spaces). Angezeigt wird `label`.
 */
export type WorkspaceId = 'flashcards' | 'mindspace' | 'timebox' | 'journal' | 'habits' | 'community';

export const WORKSPACES: Array<{ id: WorkspaceId; label: string; hint: string; icon: typeof Layers; to: string }> = [
  { id: 'flashcards', label: 'StudySpace', hint: 'Lernen & Wissen, z. B. Karteikarten', icon: Layers, to: '/' },
  { id: 'mindspace', label: 'MindSpace', hint: 'Gedanken & Notizen', icon: Brain, to: '/mindspace/inner-feeling' },
  { id: 'timebox', label: 'TimeSpace', hint: 'Zeitplanung & Fokus-Blöcke', icon: Timer, to: '/timebox' },
  { id: 'journal', label: 'JournalSpace', hint: 'Tagebuch & Reflexion', icon: BookOpen, to: '/journal' },
  { id: 'habits', label: 'HabitSpace', hint: 'Gewohnheiten & Routinen', icon: Repeat, to: '/habits' },
  { id: 'community', label: 'SocialSpace', hint: 'Austausch & Selbstoptimierung', icon: Users, to: '/community' },
];

/** Space-übergreifende Routen: gehören zu keinem Space, der zuletzt genutzte bleibt aktiv */
export const GLOBAL_ROUTES = ['/settings', '/account'];
const LAST_SPACE_KEY = 'qubitmind:last-space';

export function isGlobalRoute(pathname: string): boolean {
  return GLOBAL_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

function readLastSpace(): WorkspaceId {
  try {
    const v = localStorage.getItem(LAST_SPACE_KEY);
    return WORKSPACES.some((w) => w.id === v) ? (v as WorkspaceId) : 'flashcards';
  } catch {
    return 'flashcards';
  }
}

/** Aktueller Space anhand der Route */
export function useWorkspace(): WorkspaceId {
  const { pathname } = useLocation();
  const global = isGlobalRoute(pathname);
  // StudySpace nutzt die Wurzel-Routen (/, /library, /deck/…) → ist der Standard
  const space = global
    ? readLastSpace()
    : WORKSPACES.find((w) => {
        if (w.to === '/') return false;
        // Erstes Pfadsegment zählt (z. B. /mindspace/verlauf gehört zu MindSpace, auch wenn dessen Startseite /mindspace/inner-feeling ist)
        const base = `/${w.to.split('/')[1]}`;
        return pathname === base || pathname.startsWith(`${base}/`);
      })?.id ?? 'flashcards';

  useEffect(() => {
    if (!global) localStorage.setItem(LAST_SPACE_KEY, space);
  }, [global, space]);

  return space;
}

/** Dropdown neben dem Markennamen: wechselt zwischen den Spaces */
export function WorkspaceSwitcher({
  className,
  size = 'md',
  iconOnly = false,
}: {
  className?: string;
  size?: 'sm' | 'md';
  /** Nur das Symbol des aktuellen Spaces (eingeklappte Seitenleiste) */
  iconOnly?: boolean;
}) {
  const current = useWorkspace();
  const navigate = useNavigate();
  const active = WORKSPACES.find((w) => w.id === current)!;
  // In den Einstellungen ausgeblendete Spaces erscheinen nicht im Dropdown
  const hidden = useHiddenSpaces();

  return (
    <Menu
      align="left"
      className={className}
      panelClassName="min-w-[15rem]"
      trigger={(p) =>
        iconOnly ? (
          <button
            {...p}
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-ink/80 transition-colors hover:bg-ink/[0.06] hover:text-ink aria-expanded:bg-ink/[0.06]"
            aria-label={`Bereich wechseln (aktuell: ${active.label})`}
            title={active.label}
          >
            <active.icon size={18} />
          </button>
        ) : (
        <button
          {...p}
          type="button"
          className={cn(
            'inline-flex items-center gap-1 rounded-lg font-medium text-ink/90 transition-colors hover:bg-ink/[0.06] active:bg-ink/[0.08] aria-expanded:bg-ink/[0.06]',
            size === 'sm' ? 'h-8 px-2 text-[0.8125rem]' : 'h-9 px-2.5 text-[0.9375rem]',
          )}
          aria-label={`Bereich wechseln (aktuell: ${active.label})`}
        >
          {active.label}
          <ChevronDown size={15} className="text-muted" />
        </button>
        )
      }
      items={WORKSPACES.filter((w) => !hidden.includes(w.id)).map((w) => ({
        label: w.label,
        hint: w.hint,
        icon: <w.icon />,
        active: w.id === current,
        onSelect: () => navigate(w.to),
      }))}
    />
  );
}
