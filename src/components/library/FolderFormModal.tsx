import { useEffect, useState, type FormEvent } from 'react';
import type { Folder, IconValue } from '../../types/models';
import { IconPicker } from '../icons/IconPicker';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input } from '../ui/Field';

export function FolderFormModal({
  open,
  onClose,
  folder,
  parentName,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  /** Vorhandener Ordner → Umbenennen */
  folder?: Folder | null;
  parentName?: string | null;
  onSubmit: (name: string, icon: IconValue | null) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<IconValue | null>(null);
  useEffect(() => {
    if (open) {
      setName(folder?.name ?? '');
      setIcon(folder?.icon ?? null);
    }
  }, [open, folder]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onSubmit(name.trim(), icon);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={folder ? 'Ordner umbenennen' : 'Neuer Ordner'} className="max-w-md">
      <form onSubmit={submit} className="space-y-5 px-6 pb-6 pt-4">
        {!folder && parentName && (
          <p className="text-[0.8438rem] text-muted">
            Wird angelegt in <span className="font-medium text-ink">{parentName}</span>
          </p>
        )}
        <IconPicker
          inline
          value={icon}
          onChange={setIcon}
          fallback="folder"
          beside={
            <Field label="Name">
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Semester 3" className="h-11" />
            </Field>
          }
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" variant="primary" disabled={!name.trim()}>
            {folder ? 'Speichern' : 'Ordner anlegen'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
