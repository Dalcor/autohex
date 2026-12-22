import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes, MouseEvent } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'dark' | 'secondary' | 'secondary-on-dark' | 'ghost';
type Size = 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap ' +
  'transition-colors duration-150 ease-out active:translate-y-px ' +
  'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0 ' +
  'aria-busy:cursor-progress aria-busy:opacity-100 aria-busy:active:translate-y-0';

const variants: Record<Variant, string> = {
  // Неактивна головна — сіра, а не бліда жовта: інакше читається як «майже активна».
  primary:
    'on-accent bg-accent text-ink hover:bg-accent-hover disabled:bg-line disabled:text-ink-muted disabled:opacity-100 disabled:hover:bg-line',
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
  /**
   * Стан відправки: текст замінюється на loadingText, натискання ігноруються. Кнопка лишається у фокусі
   * (`aria-disabled`, а не `disabled`): інакше браузер скидає фокус на body посеред запиту.
   */
  loading?: boolean;
  loadingText?: string;
};

function preventClick(e: MouseEvent<HTMLButtonElement>) {
  e.preventDefault();
}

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
  onClick,
  ...props
}: ButtonProps) {
  const classes = cn(base, variants[variant], sizes[size], className);
  if (asChild) {
    return (
      <Slot.Root className={classes} onClick={onClick} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type ?? 'button'}
      className={classes}
      disabled={disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      // Під час відправки — ні повторного запиту, ні відправки форми (type="submit"). Обробник лише
      // в стані loading: Button рендериться і в серверних компонентах, де функцій у пропсах бути не може.
      onClick={loading ? preventClick : onClick}
      {...props}
    >
      {loading ? loadingText : children}
    </button>
  );
}
