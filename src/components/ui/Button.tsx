import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent/90 border border-transparent shadow-[0_1px_2px_rgba(0,0,0,0.08)]',
  secondary: 'bg-card text-ink border border-line hover:bg-ink/[0.03] shadow-[0_1px_2px_rgba(0,0,0,0.03)]',
  ghost: 'text-muted hover:text-ink hover:bg-ink/[0.05] border border-transparent',
  danger: 'bg-card text-danger border border-line hover:border-danger/50',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[0.8125rem] gap-1.5',
  md: 'h-9 px-3.5 text-[0.8438rem] gap-2',
  lg: 'h-11 px-5 text-[0.9062rem] gap-2',
  icon: 'h-9 w-9 justify-center',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 select-none items-center rounded-lg font-medium transition-colors duration-100',
        'disabled:pointer-events-none disabled:opacity-40',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
});
