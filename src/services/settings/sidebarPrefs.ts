import { useSyncExternalStore } from 'react';
import { prefChanged } from './cloudPrefs';

/**
 * Einstellung „Sidebar beim Hovern öffnen“ (lokal gespeichert, Standard: aus).
 * Ist sie an, klappt die eingeklappte Seitenleiste beim Darüberfahren als Overlay auf.
 */
const KEY = 'qubitmind:sidebar-hover-expand';
const listeners = new Set<() => void>();

const read = () => localStorage.getItem(KEY) === '1';
let value = read();

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    value = read();
    cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function setSidebarHoverExpand(on: boolean) {
  value = on;
  localStorage.setItem(KEY, on ? '1' : '0');
  listeners.forEach((l) => l());
  prefChanged();
}

export function useSidebarHoverExpand(): boolean {
  return useSyncExternalStore(subscribe, () => value);
}
