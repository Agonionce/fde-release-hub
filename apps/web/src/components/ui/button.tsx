import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-soft';
type Size = 'xs' | 'sm' | 'md';

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-brand-solid text-white shadow-card hover:bg-brand-solid-hover active:bg-brand-solid-active disabled:bg-brand-solid/50',
  secondary:
    'border border-line-strong bg-surface text-ink shadow-card hover:border-ink-4 hover:bg-canvas active:bg-rail disabled:text-ink-4 disabled:hover:bg-surface',
  ghost: 'text-ink-2 hover:bg-rail-hover hover:text-ink active:bg-rail-active disabled:text-ink-4 disabled:hover:bg-transparent',
  danger:
    'bg-alert-solid text-white shadow-card hover:bg-alert-solid-hover active:bg-alert-solid-active disabled:bg-alert-solid/50',
  'danger-soft':
    'border border-alert-line bg-surface text-alert-ink hover:bg-alert-soft active:bg-alert-soft disabled:opacity-50',
};

const SIZE: Record<Size, string> = {
  xs: 'h-6 gap-1 rounded px-2 text-xs',
  sm: 'h-7 gap-1.5 rounded-md px-2.5 text-sm',
  md: 'h-8 gap-1.5 rounded-md px-3 text-sm',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, loading = false, className, children, disabled, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-medium transition-colors duration-150 disabled:cursor-not-allowed',
        VARIANT[variant],
        SIZE[size],
        className
      )}
      {...rest}
    >
      {loading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 'sm' | 'md';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, size = 'md', className, children, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors duration-150 hover:bg-rail-hover hover:text-ink active:bg-rail-active disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-6 w-6' : 'h-8 w-8',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
