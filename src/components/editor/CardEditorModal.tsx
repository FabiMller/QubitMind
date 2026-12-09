import { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Card, CardBlock } from '../../types/models';
import { useRepository } from '../../services/repository/RepositoryProvider';
import { compressImage, imageFromClipboard } from '../../utils/imageCompression';
import { blockId } from '../../utils/id';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Field';
import { Kbd, modKey } from '../ui/Kbd';
import { SideEditor } from './SideEditor';
import { isBlockEmpty, newTextBlock } from './blockFactory';

type Side = 'front' | 'back';

interface Props {
  open: boolean;
  onClose: () => void;
  deckId: string;
  /** Zu bearbeitende Karte – `null` legt eine neue Karte an */
  card: Card | null;
  onSaved?: (card: Card) => void;
  onDeleted?: (cardId: string) => void;
}

function mediaIds(blocks: CardBlock[]): string[] {
  return blocks.flatMap((b) => (b.type === 'image' ? [b.media_id] : []));
}

export function CardEditorModal({ open, onClose, deckId, card, onSaved, onDeleted }: Props) {
  const { repo, media, invalidate } = useRepository();
  const [front, setFront] = useState<CardBlock[]>([]);
  const [back, setBack] = useState<CardBlock[]>([]);
  const [tags, setTags] = useState('');
  const [activeSide, setActiveSide] = useState<Side>('front');
  const [busy, setBusy] = useState<Side | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  /** In dieser Sitzung hochgeladene Medien – werden bei Abbruch wieder gelöscht */
  const uploadedRef = useRef<Set<string>>(new Set());

  const reset = useCallback((c: Card | null) => {
    setFront(c ? structuredClone(c.front_blocks) : [newTextBlock()]);
    setBack(c ? structuredClone(c.back_blocks) : [newTextBlock()]);
    setTags(c ? c.tags.join(', ') : '');
    setActiveSide('front');
    setError(null);
    uploadedRef.current = new Set();
    setFormKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (open) reset(card);
  }, [open, card, reset]);

  const addImages = useCallback(
    async (side: Side, files: File[]) => {
      setBusy(side);
      setError(null);
      try {
        const blocks: CardBlock[] = [];
        for (const file of files) {
          const { blob } = await compressImage(file);
          const id = await media.put(blob);
          uploadedRef.current.add(id);
          blocks.push({ id: blockId(), type: 'image', media_id: id, alt: file.name?.replace(/\.[^.]+$/, '') || undefined });
        }
        const setter = side === 'front' ? setFront : setBack;
        // Leeren Platzhalter-Textblock ersetzen
        setter((prev) => [...prev.filter((b) => !(prev.length === 1 && isBlockEmpty(b))), ...blocks]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Bild konnte nicht verarbeitet werden');
      } finally {
        setBusy(null);
      }
    },
    [media],
  );

  // Clipboard-Paste (Strg+V / Cmd+V) für Screenshots
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const file = imageFromClipboard(e);
      if (!file) return;
      e.preventDefault();
      void addImages(activeSide, [file]);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, activeSide, addImages]);

  const cleanupUploads = useCallback(
    async (keep: Set<string>) => {
      for (const id of uploadedRef.current) if (!keep.has(id)) await media.delete(id).catch(() => undefined);
      uploadedRef.current = new Set();
    },
    [media],
  );

  const handleClose = useCallback(() => {
    void cleanupUploads(new Set(mediaIds(card ? [...card.front_blocks, ...card.back_blocks] : [])));
    onClose();
  }, [card, cleanupUploads, onClose]);

  const save = useCallback(
    async (andNext: boolean) => {
      const f = front.filter((b) => !isBlockEmpty(b));
      const b = back.filter((x) => !isBlockEmpty(x));
      if (f.length === 0) {
        setError('Die Vorderseite braucht mindestens einen Block.');
        return;
      }
      setSaving(true);
      setError(null);
      try {
        const tagList = tags
          .split(',')
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean);
        const saved = card
          ? await repo.updateCard(card.id, { front_blocks: f, back_blocks: b, tags: tagList })
          : await repo.createCard({ deck_id: deckId, front_blocks: f, back_blocks: b, tags: tagList });

        // Nicht mehr referenzierte Medien entfernen
        const used = new Set(mediaIds([...f, ...b]));
        if (card) {
          for (const id of mediaIds([...card.front_blocks, ...card.back_blocks])) {
            if (!used.has(id)) await media.delete(id).catch(() => undefined);
          }
        }
        await cleanupUploads(used);
        invalidate();
        onSaved?.(saved);
        if (andNext && !card) reset(null);
        else onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen');
      } finally {
        setSaving(false);
      }
    },
    [front, back, tags, card, repo, deckId, media, cleanupUploads, invalidate, onSaved, onClose, reset],
  );

  const remove = async () => {
    if (!card) return;
    if (!window.confirm('Diese Karte endgültig löschen?')) return;
    await repo.deleteCard(card.id);
    for (const id of mediaIds([...card.front_blocks, ...card.back_blocks])) await media.delete(id).catch(() => undefined);
    await cleanupUploads(new Set());
    invalidate();
    onDeleted?.(card.id);
    onClose();
  };

  // Strg/Cmd + Enter speichert
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void save(e.shiftKey);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, save]);

  const moveBlock = (from: Side, block: CardBlock) => {
    if (from === 'front') {
      setFront((p) => p.filter((b) => b.id !== block.id));
      setBack((p) => [...p, block]);
    } else {
      setBack((p) => p.filter((b) => b.id !== block.id));
      setFront((p) => [...p, block]);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={card ? 'Karte bearbeiten' : 'Neue Karte'}
      className="max-w-6xl"
      footer={
        <>
          {card && (
            <Button variant="ghost" className="mr-auto hover:text-danger" onClick={remove}>
              <Trash2 size={14} /> Löschen
            </Button>
          )}
          {error && <span className="mr-auto text-[0.7812rem] text-danger">{error}</span>}
          <Button variant="ghost" onClick={handleClose}>
            Abbrechen
          </Button>
          {!card && (
            <Button onClick={() => save(true)} disabled={saving || busy !== null}>
              Speichern & nächste
              <Kbd>⇧{modKey}↵</Kbd>
            </Button>
          )}
          <Button variant="primary" onClick={() => save(false)} disabled={saving || busy !== null}>
            Speichern
            <Kbd className="border-accent-ink/30 bg-transparent text-accent-ink/80">{modKey}↵</Kbd>
          </Button>
        </>
      }
    >
      <div key={formKey} className="space-y-4 p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-2">
          <SideEditor
            label="Vorderseite"
            otherSideLabel="Rückseite"
            blocks={front}
            onChange={setFront}
            onMoveToOtherSide={(b) => moveBlock('front', b)}
            onImageFiles={(files) => addImages('front', files)}
            onActivate={() => setActiveSide('front')}
            active={activeSide === 'front'}
            busy={busy === 'front'}
            autoFocusFirst
          />
          <SideEditor
            label="Rückseite"
            otherSideLabel="Vorderseite"
            blocks={back}
            onChange={setBack}
            onMoveToOtherSide={(b) => moveBlock('back', b)}
            onImageFiles={(files) => addImages('back', files)}
            onActivate={() => setActiveSide('back')}
            active={activeSide === 'back'}
            busy={busy === 'back'}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-[0.75rem] font-medium text-muted" htmlFor="card-tags">
            Tags
          </label>
          <Input
            id="card-tags"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="z. B. ableitung, klausur"
            className="max-w-sm"
          />
          <p className="ml-auto touch:hidden text-[0.7188rem] text-muted">
            Tipp: Plot nur auf die Rückseite legen für den didaktischen Modus · Screenshots mit <Kbd>{modKey}</Kbd>
            <Kbd className="ml-0.5">V</Kbd> einfügen
          </p>
        </div>
      </div>
    </Modal>
  );
}
