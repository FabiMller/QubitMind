import { useEffect, useState } from 'react';
import { SyncedMediaStorage } from '../media/SyncedMediaStorage';
import { getSession, updateUserMeta, useSession } from './session';

/**
 * Profilbild: quadratisch zugeschnitten (256 px), liegt wie alle Medien lokal in IndexedDB
 * und im privaten Bucket „media“. Die media_id steht in user_metadata.avatar_id –
 * so erscheint das Bild auf allen Geräten.
 */
const media = new SyncedMediaStorage();
const SIZE = 256;

/** Bereits geladene Bilder (media_id → Object-URL), damit Avatare nicht bei jedem Rendern flackern */
const urls = new Map<string, string>();
const loading = new Map<string, Promise<string | null>>();

function loadUrl(id: string): Promise<string | null> {
  const cached = urls.get(id);
  if (cached) return Promise.resolve(cached);
  let p = loading.get(id);
  if (!p) {
    p = media
      .get(id)
      .then((blob) => {
        if (!blob) return null;
        const url = URL.createObjectURL(blob);
        urls.set(id, url);
        return url;
      })
      .catch(() => null)
      .finally(() => loading.delete(id));
    loading.set(id, p);
  }
  return p;
}

/** Object-URL des eigenen Profilbilds (oder null, solange keins da bzw. geladen ist) */
export function useAvatarUrl(): string | null {
  const { avatarId } = useSession();
  const [url, setUrl] = useState<string | null>(() => (avatarId ? urls.get(avatarId) ?? null : null));
  useEffect(() => {
    if (!avatarId) return setUrl(null);
    let alive = true;
    setUrl(urls.get(avatarId) ?? null);
    void loadUrl(avatarId).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [avatarId]);
  return url;
}

/** Bild mittig quadratisch zuschneiden und verkleinern */
async function squareImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Das Bild konnte nicht gelesen werden.');
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Das Bild konnte nicht verarbeitet werden.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
  const fallback = blob?.type === 'image/webp' ? blob : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  if (!fallback) throw new Error('Das Bild konnte nicht verarbeitet werden.');
  return fallback;
}

/** Neues Profilbild setzen (altes wird gelöscht) */
export async function setAvatar(file: File): Promise<void> {
  if (!file.type.startsWith('image/')) throw new Error('Bitte wähle eine Bilddatei.');
  const previous = getSession().avatarId;
  const blob = await squareImage(file);
  const id = await media.put(blob);
  urls.set(id, URL.createObjectURL(blob));
  try {
    await updateUserMeta({ avatar_id: id }, 'Profilbild konnte nicht gespeichert werden.');
  } catch (err) {
    await media.delete(id).catch(() => undefined);
    throw err;
  }
  if (previous && previous !== id) await media.delete(previous).catch(() => undefined);
}

/** Profilbild entfernen (zurück zu den Initialen) */
export async function removeAvatar(): Promise<void> {
  const previous = getSession().avatarId;
  await updateUserMeta({ avatar_id: null }, 'Profilbild konnte nicht entfernt werden.');
  if (previous) await media.delete(previous).catch(() => undefined);
}
