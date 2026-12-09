import { AlarmClock, CalendarClock, ChartLine, ListTodo, NotebookPen, type LucideIcon } from 'lucide-react';
import { LotusIcon } from '../icons/LotusIcon';
import type { WorkspaceId } from './WorkspaceSwitcher';

export interface SpaceTab {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Aktiv-Erkennung für die mobile Tab-Leiste */
  match: (pathname: string) => boolean;
}

/**
 * Navigation der Spaces (außer StudySpace, das eine eigene Seitenleiste mit Bibliothek hat).
 * Erscheint auf dem Desktop in der Seitenleiste und mobil als Tab-Leiste unten.
 * Neuer Tab: Eintrag hier + Route in App.tsx.
 */
export const SPACE_NAV: Partial<Record<WorkspaceId, SpaceTab[]>> = {
  timebox: [
    { to: '/timebox', label: 'TimeBox', icon: CalendarClock, match: (p) => p === '/timebox' },
    { to: '/timebox/todos', label: 'Todos', icon: ListTodo, match: (p) => p.startsWith('/timebox/todos') },
    { to: '/timebox/timer', label: 'Timer', icon: AlarmClock, match: (p) => p.startsWith('/timebox/timer') },
  ],
  journal: [
    // Übersicht, Lesen, Erstellen und Bearbeiten gehören alle zum Tab „Journal“
    { to: '/journal', label: 'Journal', icon: NotebookPen, match: (p) => p === '/journal' || p.startsWith('/journal/') },
  ],
  mindspace: [
    {
      to: '/mindspace/inner-feeling',
      label: 'InnerFeeling',
      icon: LotusIcon,
      match: (p) => p.startsWith('/mindspace/inner-feeling'),
    },
    { to: '/mindspace/verlauf', label: 'Verlauf', icon: ChartLine, match: (p) => p.startsWith('/mindspace/verlauf') },
  ],
};
