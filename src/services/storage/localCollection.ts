import { useSyncExternalStore } from 'react';
import { notifyWrite, registerReload } from './writeHooks';

/**
 * Reaktive Liste in LocalStorage (z. B. Zeitblöcke, Todos).
 * Lesen über `use()` (useSyncExternalStore), Schreiben über `set()`.
 * Änderungen aus anderen Browser-Tabs und aus der Cloud-Synchronisierung werden übernommen.
 * `normalize` ergänzt beim Lesen Felder, die ältere gespeicherte Einträge noch nicht haben.
 */
export function createLocalCollection<T>(key: string, normalize?: (raw: T) => T) {
  const listeners = new Set<() => void>();

  const read = (): T[] => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (!Array.isArray(v)) return [];
      return normalize ? (v as T[]).map(normalize) : (v as T[]);
    } catch {
      return [];
    }
  };

  let items: T[] = read();

  // Nach dem Abholen aus der Cloud neu einlesen
  registerReload(key, () => {
    items = read();
    listeners.forEach((l) => l());
  });

  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key) return;
      items = read();
      cb();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener('storage', onStorage);
    };
  };

  return {
    get: () => items,
    set(next: T[]) {
      items = next;
      localStorage.setItem(key, JSON.stringify(items));
      notifyWrite(key, items);
      listeners.forEach((l) => l());
    },
    use: (): T[] => useSyncExternalStore(subscribe, () => items),
  };
}
