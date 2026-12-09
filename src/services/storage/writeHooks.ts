/**
 * Verbindung zwischen den lokalen Speichern und der Cloud-Synchronisierung.
 * - notifyWrite: jeder Speicher meldet hier, wenn er einen LocalStorage-Schlüssel neu geschrieben hat.
 * - registerReload/reloadKey: nach dem Abholen von Cloud-Daten lesen die Speicher ihren Schlüssel neu ein.
 * Eigenes Modul, damit Speicher und Sync-Engine sich nicht gegenseitig importieren.
 */
type WriteListener = (key: string, value: unknown) => void;

const writeListeners = new Set<WriteListener>();
const reloaders = new Map<string, Set<() => void>>();

export function notifyWrite(key: string, value: unknown) {
  writeListeners.forEach((l) => l(key, value));
}

export function onWrite(fn: WriteListener): () => void {
  writeListeners.add(fn);
  return () => writeListeners.delete(fn);
}

export function registerReload(key: string, fn: () => void): () => void {
  const set = reloaders.get(key) ?? new Set();
  set.add(fn);
  reloaders.set(key, set);
  return () => set.delete(fn);
}

export function reloadKey(key: string) {
  reloaders.get(key)?.forEach((fn) => fn());
}
