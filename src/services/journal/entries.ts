import { useEffect, useState } from 'react';
import type { JournalEntry, JournalEntryInput, JournalMedia, UUID } from '../../types/models';
import { uuid } from '../../utils/id';
import type { IMediaStorage } from '../media/IMediaStorage';
import { createLocalCollection } from '../storage/localCollection';

/**
 * Speicher für Journal-Einträge (JournalSpace).
 * Phase 1: Einträge in LocalStorage, Bilder/Videos als Blobs im Media-Storage (IndexedDB).
 * Phase 2: Supabase-Tabelle `journal_entries` + Storage-Bucket.
 */
const col = createLocalCollection<JournalEntry>('qubitmind:v1:journal');

export const journalStore = {
  get: (id: UUID) => col.get().find((e) => e.id === id),
  list: () => col.get(),

  create(input: JournalEntryInput, createdAt?: string): JournalEntry {
    const now = new Date().toISOString();
    const entry: JournalEntry = { id: uuid(), user_id: null, ...input, created_at: createdAt ?? now, updated_at: now };
    col.set([entry, ...col.get()]);
    return entry;
  },

  update(id: UUID, input: JournalEntryInput, createdAt?: string) {
    const now = new Date().toISOString();
    col.set(col.get().map((e) => (e.id === id ? { ...e, ...input, created_at: createdAt ?? e.created_at, updated_at: now } : e)));
  },

  /** Medienliste ersetzen, ohne das Bearbeitungsdatum zu ändern (z. B. nachgetragene Maße) */
  setMedia(id: UUID, media: JournalMedia[]) {
    col.set(col.get().map((e) => (e.id === id ? { ...e, media } : e)));
  },

  /** Eintrag samt seiner Medien löschen */
  async remove(id: UUID, media: IMediaStorage) {
    const entry = journalStore.get(id);
    col.set(col.get().filter((e) => e.id !== id));
    await Promise.all((entry?.media ?? []).map((m) => media.delete(m.id).catch(() => undefined)));
  },
};

/** Pixelmaße eines Bildes oder Videos (null, wenn nicht lesbar) */
export async function measureMedia(blob: Blob, kind: JournalMedia['kind']): Promise<{ width: number; height: number } | null> {
  try {
    if (kind === 'image') {
      const bmp = await createImageBitmap(blob);
      const size = { width: bmp.width, height: bmp.height };
      bmp.close();
      return size;
    }
    const url = URL.createObjectURL(blob);
    try {
      return await new Promise((resolve) => {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.muted = true;
        v.onloadedmetadata = () => resolve(v.videoWidth ? { width: v.videoWidth, height: v.videoHeight } : null);
        v.onerror = () => resolve(null);
        v.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

/** Fehlende Maße bei älteren Einträgen einmalig nachtragen */
export async function backfillMediaSizes(media: IMediaStorage) {
  for (const entry of col.get()) {
    if (entry.media.every((m) => m.width)) continue;
    const next = await Promise.all(
      entry.media.map(async (m) => {
        if (m.width) return m;
        const blob = await media.get(m.id);
        const size = blob && (await measureMedia(blob, m.kind));
        return size ? { ...m, ...size } : m;
      }),
    );
    journalStore.setMedia(entry.id, next);
  }
}

/** Alle Einträge (reaktiv) */
export const useJournalEntries = col.use;

/** Object-URL für eine gespeicherte Mediendatei (wird beim Unmount freigegeben) */
export function useMediaUrl(media: IMediaStorage, id: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return setUrl(null);
    let active = true;
    let created: string | null = null;
    media
      .get(id)
      .then((blob) => {
        if (!active || !blob) return;
        created = URL.createObjectURL(blob);
        setUrl(created);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
      setUrl(null);
    };
  }, [media, id]);
  return url;
}

const dateFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

export const formatJournalDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatJournalShortDate = (iso: string) => shortDateFmt.format(new Date(iso));
export const formatJournalTime = (iso: string) => `${timeFmt.format(new Date(iso))} Uhr`;
