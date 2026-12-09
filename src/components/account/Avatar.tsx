import { useState } from 'react';
import { useAvatarUrl } from '../../services/account/avatar';
import { cn } from '../../utils/cn';

/** Runder Avatar: Profilbild des Kontos, sonst Initialen */
export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  const url = useAvatarUrl();
  // Bild defekt oder nicht ladbar → Initialen
  const [broken, setBroken] = useState<string | null>(null);
  if (url && broken !== url) {
    return (
      <img
        src={url}
        alt=""
        aria-hidden
        draggable={false}
        onError={() => setBroken(url)}
        className={cn('shrink-0 rounded-full object-cover', className)}
        style={{ width: size, height: size }}
      />
    );
  }
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?';
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-accent-ink', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      aria-hidden
    >
      {initials}
    </span>
  );
}
