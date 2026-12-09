import { clear, createStore, del, get, keys, set, type UseStore } from 'idb-keyval';
import { uuid } from '../../utils/id';
import type { IMediaStorage } from './IMediaStorage';

/**
 * Speichert Bilder als Blobs in IndexedDB (umgeht das ~5-MB-Limit von LocalStorage).
 */
export class IndexedDBMediaStorage implements IMediaStorage {
  readonly kind = 'indexeddb' as const;
  private store: UseStore;
  /** Medien aus der Zeit vor der Umbenennung (nur lesend) */
  private legacy: UseStore;

  constructor(dbName = 'qubitmind-media', storeName = 'blobs') {
    this.store = createStore(dbName, storeName);
    this.legacy = createStore('memoforge-media', 'blobs');
  }

  async put(blob: Blob, id: string = uuid()): Promise<string> {
    await set(id, blob, this.store);
    return id;
  }

  async get(id: string): Promise<Blob | null> {
    const value = (await get<Blob | string>(id, this.store)) ?? (await get<Blob | string>(id, this.legacy).catch(() => undefined));
    if (!value) return null;
    // Rückwärtskompatibel: ältere Einträge als Data-URL
    if (typeof value === 'string') {
      const res = await fetch(value);
      return res.blob();
    }
    return value;
  }

  async delete(id: string): Promise<void> {
    await del(id, this.store);
  }

  /** Alle gespeicherten IDs (für den ersten Upload in die Cloud) */
  async keys(): Promise<string[]> {
    return (await keys(this.store)).map(String);
  }

  /** Alles löschen (wenn sich in diesem Browser ein anderes Konto anmeldet) */
  async clear(): Promise<void> {
    await clear(this.store);
  }
}
