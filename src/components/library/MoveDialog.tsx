import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { FolderPicker } from './FolderPicker';
import type { FolderOption } from '../../utils/folderTree';

export function MoveDialog({
  open,
  onClose,
  itemLabel,
  options,
  current,
  onMove,
}: {
  open: boolean;
  onClose: () => void;
  itemLabel: string;
  options: FolderOption[];
  current: string | null;
  onMove: (target: string | null) => Promise<void>;
}) {
  const [target, setTarget] = useState<string | null>(current);
  useEffect(() => {
    if (open) setTarget(current);
  }, [open, current]);

  return (
    <Modal open={open} onClose={onClose} title="Verschieben" className="max-w-md">
      <div className="space-y-4 px-6 pb-6 pt-3">
        <p className="text-[0.8438rem] text-muted">
          Wohin soll <span className="font-medium text-ink">„{itemLabel}“</span> verschoben werden?
        </p>
        <FolderPicker options={options} value={target} onChange={setTarget} />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button
            variant="primary"
            disabled={target === current}
            onClick={async () => {
              await onMove(target);
              onClose();
            }}
          >
            Hierher verschieben
          </Button>
        </div>
      </div>
    </Modal>
  );
}
