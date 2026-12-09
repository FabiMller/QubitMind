import { forwardRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export const inputClass =
  'w-full rounded-lg border border-line bg-card px-3 text-[0.875rem] text-ink placeholder:text-muted/70 ' +
  'transition-colors focus:border-accent-fg/60 focus:outline-none focus:ring-2 focus:ring-accent/50 focus-visible:outline-none';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(inputClass, 'h-9', className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...props },
  ref,
) {
  return <textarea ref={ref} className={cn(inputClass, 'py-2 leading-relaxed', className)} {...props} />;
});

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-[0.8125rem] font-medium text-ink/80">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.7188rem] text-muted">{hint}</span>}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('inline-flex cursor-pointer select-none items-center gap-2 text-[0.8125rem]', className)}>
      <span
        role="switch"
        aria-checked={checked}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            onChange(!checked);
          }
        }}
        onClick={(e) => {
          e.preventDefault();
          onChange(!checked);
        }}
        className={cn(
          'relative h-[1.125rem] w-[1.875rem] shrink-0 rounded-full border transition-colors',
          checked ? 'border-accent bg-accent' : 'border-line bg-app',
        )}
      >
        <span
          className={cn(
            'absolute top-[0.125rem] h-3 w-3 rounded-full transition-transform',
            checked ? 'translate-x-[0.875rem] bg-accent-ink' : 'translate-x-[0.125rem] bg-muted/70',
          )}
        />
      </span>
      <span onClick={(e) => { e.preventDefault(); onChange(!checked); }}>{label}</span>
    </label>
  );
}
