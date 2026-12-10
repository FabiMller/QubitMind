import type { IMediaStorage } from './IMediaStorage';
import { downloadMedia, localMedia, queueMedia } from '../sync/syncEngine';

/**
 * Medien (Bilder/Videos) lokal in IndexedDB, zusätzlich im privaten Supabase-Bucket „media“
 * unter {user_id}/{media_id}. Lesen immer zuerst lokal; fehlt eine Datei (anderes Gerät),
 * wird sie aus der Cloud geladen und lokal zwischengespeichert.
 * Ohne Anmeldung verhält sich das wie der reine IndexedDB-Speicher.
 */
export class SyncedMediaStorage implements IMediaStorage {
  readonly kind = 'indexeddb' as const;

  async put(blob: Blob, id?: string): Promise<string> {
    if (!blob.size) throw new Error('Die Datei ist leer.');
    // Als eigenständige Kopie speichern: Dateien aus der Dateiauswahl (File) werden in Safari
    // in IndexedDB sonst teils nur als Verweis abgelegt und sind später leer bzw. unlesbar.
    const copy = blob instanceof File ? new Blob([await blob.arrayBuffer()], { type: blob.type }) : blob;
    const mid = await localMedia.put(copy, id);
    queueMedia(mid, 'up');
    return mid;
  }

  async get(id: string): Promise<Blob | null> {
    const local = await localMedia.get(id);
    if (local) return local;
    const remote = await downloadMedia(id);
    if (remote) await localMedia.put(remote, id).catch(() => undefined);
    return remote;
  }

  async delete(id: string): Promise<void> {
    await localMedia.delete(id);
    queueMedia(id, 'del');
  }
}
