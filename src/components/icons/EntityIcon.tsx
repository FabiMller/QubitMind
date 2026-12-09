import { Folder, FolderOpen, Layers, Timer } from 'lucide-react';
import type { IconValue } from '../../types/models';
import { ICON_MAP } from './iconData';
import { cn } from '../../utils/cn';

export type IconFallback = 'folder' | 'folder-open' | 'deck' | 'task';

const FALLBACKS = { folder: Folder, 'folder-open': FolderOpen, deck: Layers, task: Timer } as const;

/**
 * Symbol eines Ordners oder Decks: Emoji, gewähltes Icon (grau) oder Standard-Symbol.
 * `size` in px (wie bei lucide); Emojis werden auf dieselbe Box skaliert.
 */
export function EntityIcon({
  icon,
  fallback,
  size = 16,
  className,
}: {
  icon?: IconValue | null;
  fallback: IconFallback;
  size?: number;
  className?: string;
}) {
  if (icon?.type === 'emoji') {
    return (
      <span
        role="img"
        aria-hidden
        className={cn('inline-flex shrink-0 select-none items-center justify-center leading-none', className)}
        style={{ width: size, height: size, fontSize: size * 0.95 }}
      >
        {icon.value}
      </span>
    );
  }
  const Icon = (icon?.type === 'icon' && ICON_MAP[icon.name]) || FALLBACKS[fallback];
  return <Icon size={size} className={cn('shrink-0', className)} />;
}
