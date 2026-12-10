import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { useRepository } from '../../services/repository/RepositoryProvider';
import type { ImageBlock } from '../../types/models';
import { cn } from '../../utils/cn';

/** Lädt einen Bild-Blob aus dem Media-Storage (IndexedDB) und rendert ihn. */
export function ImageBlockRenderer({ block, className }: { block: ImageBlock; className?: string }) {
  const { media } = useRepository();
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    let objectUrl: string | null = null;
    let active = true;
    // Eingebettetes Bild aus dem Import (noch nicht gespeichert) direkt anzeigen
    if (block.media_id.startsWith('data:')) {
      setUrl(block.media_id);
      setStatus('ready');
      return;
    }
    setStatus('loading');
    media
      .get(block.media_id)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setStatus('missing');
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setStatus('ready');
      })
      .catch(() => active && setStatus('missing'));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [media, block.media_id]);

  return (
    <figure className={cn('my-1', className)}>
      {status === 'loading' && <div className="h-40 w-full animate-pulse rounded-md bg-ink/[0.04]" />}
      {status === 'missing' && (
        <div className="flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line text-[0.75rem] text-muted">
          <ImageOff size={18} />
          Bild nicht gefunden
        </div>
      )}
      {status === 'ready' && url && (
        <img
          src={url}
          alt={block.alt ?? block.caption ?? ''}
          className="mx-auto max-h-[26.25rem] max-w-full rounded-md border border-line object-contain"
          draggable={false}
        />
      )}
      {block.caption && <figcaption className="mt-2 text-center text-[0.7812rem] text-muted">{block.caption}</figcaption>}
    </figure>
  );
}
