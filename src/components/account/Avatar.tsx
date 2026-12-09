import { cn } from '../../utils/cn';

/** Runder Avatar mit Initialen (bis Profilbilder existieren) */
export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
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
