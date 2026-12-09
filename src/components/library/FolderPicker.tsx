import type { ReactNode } from 'react';
import { Check, Library } from 'lucide-react';
import { EntityIcon } from '../icons/EntityIcon';
import type { FolderOption } from '../../utils/folderTree';
import { cn } from '../../utils/cn';

function Row({
  id,
  label,
  depth,
  icon,
  selected,
  onSelect,
}: {
  id: string | null;
  label: string;
  depth: number;
  icon: ReactNode;
  selected: boolean;
  onSelect: (id: string | null) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg py-2 pr-3 text-left text-[0.8438rem] transition-colors',
        selected ? 'bg-accent/40 text-ink' : 'hover:bg-ink/[0.04]',
      )}
      style={{ paddingLeft: 12 + depth * 18 }}
    >
      <span className={cn(selected ? 'text-accent-fg' : 'text-muted')}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {selected && <Check size={15} className="text-accent-fg" />}
    </button>
  );
}

/** Auswahl eines Zielordners als eingerückte Baumliste */
export function FolderPicker({
  options,
  value,
  onChange,
}: {
  options: FolderOption[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  return (
    <div className="max-h-[46vh] space-y-0.5 overflow-y-auto rounded-xl border border-line p-1.5 scrollbar-thin">
      <Row id={null} label="Bibliothek (oberste Ebene)" depth={0} icon={<Library size={16} />} selected={value === null} onSelect={onChange} />
      {options.map((o) => (
        <Row key={o.id} id={o.id} label={o.name} depth={o.depth + 1} icon={<EntityIcon icon={o.icon} fallback="folder" size={16} />} selected={value === o.id} onSelect={onChange} />
      ))}
    </div>
  );
}
