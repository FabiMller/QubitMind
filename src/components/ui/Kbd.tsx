import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex touch:hidden h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded border border-line bg-app px-1',
        'font-mono text-[0.6562rem] font-medium leading-none text-muted',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const modKey = isMac ? '⌘' : 'Ctrl';
