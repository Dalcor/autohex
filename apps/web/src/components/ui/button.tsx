import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'dark' | 'secondary' | 'secondary-on-dark' | 'ghost';
type Size = 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap ' +
  'transition-colors duration-150 ease-out active:translate-y-px ' +
  'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0 ' +
  'aria-busy:cursor-progress aria-busy:opacity-100';

const variants: Record<Variant, string> = {
  primary: 'on-accent bg-accent text-ink hover:bg-accent-hover',
  dark: 'bg-ink text-paper hover:bg-ink/85',
  secondary: 'border-2 border-ink text-ink hover:bg-ink hover:text-paper',
  'secondary-on-dark': 'border-2 border-paper text-paper hover:bg-paper hover:text-ink',
  ghost: 'text-ink underline-offset-4 hover:underline',
};

const sizes: Record<Size, string> = {
  md: 'min-h-12 px-4 text-base',
  lg: 'min-h-14 px-6 text-lg',
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  /** Рендерить дочірній елемент (наприклад, <Link>) зі стилями кнопки. */
  asChild?: boolean;
  /** Стан відправки: кнопка неактивна, текст замінюється на loadingText. */
  loading?: boolean;
  loadingText?: string;
};

export function Button({
  variant = 'primary',
  size = 'md',
  asChild = false,
  loading = false,
  loadingText = 'Надсилаємо…',
  className,
  children,
  disabled,
  type,
  ...props
}: ButtonProps) {
  const classes = cn(base, variants[variant], sizes[size], className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type ?? 'button'}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? loadingText : children}
    </button>
  );
}
