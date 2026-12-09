/**
 * Clientseitige Bildkomprimierung: Canvas-Resize auf max. 1600 px Breite,
 * Export als WebP (Fallback JPEG). SVG und GIF bleiben unverändert.
 */
import type { ClipboardEvent as ReactClipboardEvent } from 'react';

export const MAX_IMAGE_WIDTH = 1600;

export interface CompressedImage {
  blob: Blob;
  width: number;
  height: number;
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Bild konnte nicht geladen werden'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function compressImage(file: Blob, maxWidth = MAX_IMAGE_WIDTH): Promise<CompressedImage> {
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
    const img = await loadImage(file);
    return { blob: file, width: img.naturalWidth, height: img.naturalHeight };
  }

  const img = await loadImage(file);
  const scale = Math.min(1, maxWidth / img.naturalWidth);
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { blob: file, width: img.naturalWidth, height: img.naturalHeight };
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  let blob = await canvasToBlob(canvas, 'image/webp', 0.85);
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.85);
  }
  // Nur ersetzen, wenn die Komprimierung tatsächlich kleiner ist
  if (!blob || (scale === 1 && blob.size >= file.size)) {
    return { blob: file, width, height };
  }
  return { blob, width, height };
}

export function imageFromClipboard(e: ClipboardEvent | ReactClipboardEvent): File | null {
  const items = e.clipboardData?.items;
  if (!items) return null;
  for (const item of Array.from(items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
}
