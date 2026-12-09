import { useSyncExternalStore } from 'react';
import type { WorkspaceId } from '../../components/layout/WorkspaceSwitcher';
import { prefChanged } from './cloudPrefs';

/**
 * Welche Spaces im Space-Dropdown erscheinen (App-Einstellung, lokal + im Konto gespeichert).
 * Standard: alle sichtbar. Mindestens ein Space bleibt immer sichtbar.
 */
const KEY = 'qubitmind:hidden-spaces';
const listeners = new Set<() => void>();

function read(): WorkspaceId[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as WorkspaceId[]) : [];
  } catch {
    return [];
  }
}

let hidden: WorkspaceId[] = read();

function subscribe(cb: () => void) {
  listeners.add(cb);
  // Änderungen aus anderen Tabs übernehmen
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    hidden = read();
    cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function setSpaceVisible(id: WorkspaceId, visible: boolean) {
  hidden = visible ? hidden.filter((h) => h !== id) : [...new Set([...hidden, id])];
  localStorage.setItem(KEY, JSON.stringify(hidden));
  listeners.forEach((l) => l());
  prefChanged();
}

/** Liste der ausgeblendeten Spaces (reaktiv) */
export function useHiddenSpaces(): WorkspaceId[] {
  return useSyncExternalStore(subscribe, () => hidden);
}
