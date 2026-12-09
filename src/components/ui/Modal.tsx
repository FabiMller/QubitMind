import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** Platzierung: zentriert oder oben (für Command Palette) */
  align?: 'center' | 'top';
  hideClose?: boolean;
}

export function Modal({ open, onClose, title, children, footer, className, align = 'center', hideClose }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Fokus in das Panel setzen, falls kein Element autoFocus hat
    requestAnimationFrame(() => {
      if (panelRef.current && !panelRef.current.contains(document.activeElement)) panelRef.current.focus();
    });
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-50 flex justify-center bg-black/60',
        // Smartphone: Bottom-Sheet über volle Breite · ab sm: zentrierter Dialog
        align === 'center' ? 'items-end sm:items-center sm:px-4 sm:py-8' : 'items-start px-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-4 sm:pt-[12vh]',
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className={cn(
          'flex w-full max-w-lg flex-col border border-line bg-card shadow-[0_24px_48px_-16px_rgba(0,0,0,0.25)] outline-none',
          align === 'center'
            ? 'max-h-[94dvh] animate-sheet-up rounded-t-3xl pb-safe sm:max-h-full sm:animate-fade-in sm:rounded-2xl sm:pb-0'
            : 'max-h-[80dvh] animate-fade-in rounded-2xl',
          className,
        )}
      >
        {align === 'center' && <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-ink/15 sm:hidden" aria-hidden />}
        {(title || !hideClose) && (
          <div className="flex items-center justify-between gap-4 px-6 pb-1 pt-5">
            <div className="text-[1.0625rem] font-semibold tracking-[-0.01em]">{title}</div>
            {!hideClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-muted hover:bg-ink/[0.05] hover:text-ink"
                aria-label="Schließen"
              >
                <X size={16} />
              </button>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 sm:px-6 sm:py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
