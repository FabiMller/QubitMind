import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Deck, IconValue } from '../../types/models';
import { IconPicker } from '../icons/IconPicker';
import { DEFAULT_DECK_SETTINGS } from '../../types/models';
import { useRepoQuery, useRepository } from '../../services/repository/RepositoryProvider';
import { buildTree, flattenFolders } from '../../utils/folderTree';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input, Textarea, inputClass } from '../ui/Field';
import { cn } from '../../utils/cn';
import { DeadlineField } from '../library/Deadline';
import { inheritedDeadline } from '../../utils/deadline';

interface Props {
  open: boolean;
  onClose: () => void;
  deck?: Deck | null;
  defaultFolderId?: string | null;
  onSaved?: (deck: Deck) => void;
}

export function DeckFormModal({ open, onClose, deck, defaultFolderId = null, onSaved }: Props) {
  const { repo, invalidate } = useRepository();
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState<IconValue | null>(null);
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [folderId, setFolderId] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [newPerDay, setNewPerDay] = useState(DEFAULT_DECK_SETTINGS.newCardsPerDay);
  const [maxReviews, setMaxReviews] = useState(DEFAULT_DECK_SETTINGS.maxReviewsPerDay);
  const [ease, setEase] = useState(DEFAULT_DECK_SETTINGS.startingEase);

  const { data: folders } = useRepoQuery((r) => r.listFolders(), [open]);
  const folderOptions = useMemo(() => (folders ? flattenFolders(buildTree(folders, [])) : []), [folders]);

  useEffect(() => {
    if (!open) return;
    setTitle(deck?.title ?? '');
    setIcon(deck?.icon ?? null);
    setDescription(deck?.description ?? '');
    setTags(deck?.tags.join(', ') ?? '');
    setFolderId(deck ? deck.folder_id : defaultFolderId);
    setDeadline(deck?.deadline ?? null);
    const s = deck?.settings ?? DEFAULT_DECK_SETTINGS;
    setNewPerDay(s.newCardsPerDay);
    setMaxReviews(s.maxReviewsPerDay);
    setEase(s.startingEase);
    setShowAdvanced(false);
  }, [open, deck, defaultFolderId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      icon,
      description: description.trim(),
      folder_id: folderId,
      deadline,
      tags: tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean),
      settings: {
        newCardsPerDay: Math.max(0, Math.round(newPerDay)),
        maxReviewsPerDay: Math.max(0, Math.round(maxReviews)),
        startingEase: Math.min(3.5, Math.max(1.3, ease)),
      },
    };
    const saved = deck ? await repo.updateDeck(deck.id, payload) : await repo.createDeck(payload);
    invalidate();
    onSaved?.(saved);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={deck ? 'Deck bearbeiten' : 'Neues Deck'}>
      <form onSubmit={submit} className="space-y-4 px-6 pb-6 pt-4">
        <IconPicker
          inline
          value={icon}
          onChange={setIcon}
          fallback="deck"
          beside={
            <Field label="Titel">
              <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Organische Chemie" className="h-11" />
            </Field>
          }
        />
        <Field label="Beschreibung">
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ordner">
            <select
              value={folderId ?? ''}
              onChange={(e) => setFolderId(e.target.value || null)}
              className={cn(inputClass, 'h-9')}
            >
              <option value="">Bibliothek (oberste Ebene)</option>
              {folderOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {'   '.repeat(o.depth)}
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tags">
            <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="chemie, klausur" />
          </Field>
        </div>

        <DeadlineField value={deadline} onChange={setDeadline} inherited={folders ? inheritedDeadline(folders, folderId) : null} />

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="text-[0.8125rem] text-muted underline-offset-2 hover:text-ink hover:underline"
        >
          {showAdvanced ? 'Lerneinstellungen ausblenden' : 'Lerneinstellungen anzeigen'}
        </button>
        {showAdvanced && (
          <div className="grid grid-cols-3 gap-3">
            <Field label="Neue / Tag">
              <Input type="number" min={0} value={newPerDay} onChange={(e) => setNewPerDay(Number(e.target.value))} />
            </Field>
            <Field label="Max. Wdh. / Tag">
              <Input type="number" min={0} value={maxReviews} onChange={(e) => setMaxReviews(Number(e.target.value))} />
            </Field>
            <Field label="Start-Ease">
              <Input type="number" min={1.3} max={3.5} step={0.05} value={ease} onChange={(e) => setEase(Number(e.target.value))} />
            </Field>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" variant="primary" disabled={!title.trim()}>
            {deck ? 'Speichern' : 'Deck anlegen'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
