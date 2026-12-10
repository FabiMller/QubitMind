import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Camera, ChevronLeft, ImagePlus, Trash2 } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { CameraCapture } from '../../components/journal/CameraCapture';
import { Lightbox } from '../../components/journal/Lightbox';
import {
  EditableText,
  JOURNAL_BODY_CLASS,
  JOURNAL_TITLE_CLASS,
  JournalArticle,
  JournalDateLine,
  JournalMediaLayout,
} from '../../components/journal/JournalArticle';
import { Button } from '../../components/ui/Button';
import { useRepository } from '../../services/repository/RepositoryProvider';
import { journalStore, measureMedia, useJournalEntries } from '../../services/journal/entries';
import type { JournalMedia } from '../../types/models';

/** Höchstzahl an Bildern/Videos pro Eintrag */
const MAX_MEDIA = 10;

/**
 * JournalSpace › Eintrag anlegen oder bearbeiten (/journal/new, /journal/:entryId/edit).
 * Sieht genau aus wie die Lese-Ansicht (gleiche Bausteine), Titel und Text werden direkt im Artikel bearbeitet.
 * Medien werden sofort im Media-Storage abgelegt; wird nicht gespeichert, räumt die Seite sie wieder weg.
 */
export function JournalEntryPage() {
  const { entryId = 'new' } = useParams();
  // key → beim Wechsel zu einem anderen Eintrag frischer Zustand
  return <JournalEditor key={entryId} entryId={entryId} />;
}

function JournalEditor({ entryId }: { entryId: string }) {
  const isNew = entryId === 'new';
  // Zurück: neuer Eintrag → Übersicht, Bearbeiten → Lese-Ansicht
  const backTo = isNew ? '/journal' : `/journal/${entryId}`;
  useAppBar(isNew ? 'Neuer Eintrag' : 'Bearbeiten', backTo);
  const navigate = useNavigate();
  const { media } = useRepository();
  // Reaktiv, damit ein in einem anderen Tab gelöschter Eintrag erkannt wird
  const entries = useJournalEntries();
  const existing = isNew ? undefined : entries.find((e) => e.id === entryId);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [text, setText] = useState(existing?.text ?? '');
  const [items, setItems] = useState<JournalMedia[]>(existing?.media ?? []);
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  /** Belegte Plätze inkl. gerade laufender Uploads (synchron, damit das Limit auch bei schnellen Aufnahmen hält) */
  const slots = useRef(existing?.media.length ?? 0);
  const [limitHint, setLimitHint] = useState(false);
  // Datum/Uhrzeit des Eintrags – neu: Zeitpunkt beim Öffnen; in der Datumszeile änderbar
  const [createdAt, setCreatedAt] = useState(() => existing?.created_at ?? new Date().toISOString());

  /** In dieser Sitzung hinzugefügte Medien – werden ohne Speichern wieder gelöscht */
  const added = useRef(new Set<string>());
  const saved = useRef(false);
  useEffect(
    () => () => {
      if (saved.current) return;
      added.current.forEach((id) => void media.delete(id).catch(() => undefined));
      added.current.clear();
    },
    [media],
  );

  if (!isNew && !existing) return <Navigate to="/journal" replace />;

  const addBlob = async (blob: Blob, kind: JournalMedia['kind']) => {
    if (!blob.size) return; // leere Aufnahme/Datei ignorieren
    if (slots.current >= MAX_MEDIA) {
      setLimitHint(true);
      setCameraOpen(false);
      return;
    }
    slots.current += 1;
    if (slots.current >= MAX_MEDIA) setCameraOpen(false);
    const [id, size] = await Promise.all([media.put(blob), measureMedia(blob, kind)]);
    added.current.add(id);
    setItems((list) => [...list, { id, kind, mime: blob.type, ...size }]);
  };

  const onFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const usable = files.filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
    // Nur so viele übernehmen, wie noch Platz ist
    if (usable.length > MAX_MEDIA - slots.current) setLimitHint(true);
    for (const f of usable.slice(0, Math.max(0, MAX_MEDIA - slots.current))) {
      if (f.type.startsWith('image/')) await addBlob(f, 'image');
      else if (f.type.startsWith('video/')) await addBlob(f, 'video');
    }
  };

  const removeItem = (id: string) => {
    setItems((list) => list.filter((m) => m.id !== id));
    slots.current = Math.max(0, slots.current - 1);
    setLimitHint(false);
    // Neu hinzugefügte sofort löschen; bestehende erst beim Speichern
    if (added.current.delete(id)) void media.delete(id).catch(() => undefined);
  };

  const canSave = !!(title.trim() || text.trim() || items.length);
  const full = items.length >= MAX_MEDIA;

  const save = async () => {
    if (!canSave) return;
    const input = { title: title.trim(), text: text.trimEnd(), media: items };
    if (existing) {
      const kept = new Set(items.map((m) => m.id));
      await Promise.all(existing.media.filter((m) => !kept.has(m.id)).map((m) => media.delete(m.id).catch(() => undefined)));
      journalStore.update(existing.id, input, createdAt);
      saved.current = true;
      navigate(backTo, { replace: true });
    } else {
      const created = journalStore.create(input, createdAt);
      saved.current = true;
      navigate(`/journal/${created.id}`, { replace: true });
    }
  };

  const remove = async () => {
    if (!existing || !window.confirm('Diesen Eintrag wirklich löschen?')) return;
    await journalStore.remove(existing.id, media);
    navigate('/journal', { replace: true });
  };


  return (
    <div className="mx-auto max-w-2xl">
      {/* Aktionen (außerhalb des Artikels, damit dieser aussieht wie beim Lesen) */}
      <div className="mb-5 flex items-center gap-2">
        <Link to={backTo} className="hidden items-center gap-1 text-[0.875rem] text-muted hover:text-ink md:inline-flex">
          <ChevronLeft size={17} /> {isNew ? 'Journal' : 'Abbrechen'}
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {existing && (
            <Button variant="ghost" size="icon" onClick={remove} aria-label="Eintrag löschen" title="Eintrag löschen">
              <Trash2 size={17} />
            </Button>
          )}
          <Button variant="primary" onClick={save} disabled={!canSave}>
            Speichern
          </Button>
        </div>
      </div>

      <JournalArticle>
        <JournalDateLine iso={createdAt} onChange={setCreatedAt} />
        <EditableText initial={title} onChange={setTitle} placeholder="Titel" label="Titel" className={JOURNAL_TITLE_CLASS} singleLine />
        <JournalMediaLayout
          items={items}
          media={media}
          onOpen={setViewing}
          onRemove={removeItem}
          footer={
            // Unter den Bildern, linksbündig
            <div className="font-sans">
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setCameraOpen(true)} disabled={full}>
                  <Camera size={15} /> Aufnehmen
                </Button>
                <Button size="sm" onClick={() => fileRef.current?.click()} disabled={full}>
                  <ImagePlus size={15} /> Hochladen
                </Button>
                <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={onFiles} />
              </div>
              {(full || limitHint) && (
                <p className="mt-1.5 text-[0.75rem] text-muted">Maximal {MAX_MEDIA} Bilder/Videos pro Eintrag.</p>
              )}
            </div>
          }
        />
        <EditableText initial={text} onChange={setText} placeholder="Was ist heute passiert?" label="Text" className={`${JOURNAL_BODY_CLASS} min-h-[10rem]`} />
      </JournalArticle>

      <Lightbox items={items} index={viewing} media={media} onIndex={setViewing} onClose={() => setViewing(null)} />
      <CameraCapture open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(blob, kind) => void addBlob(blob, kind)} />
    </div>
  );
}
