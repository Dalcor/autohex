'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';

type WizardBarProps = {
  /** Рядок над кнопками: що вже обрано на кроці («Обрано 2: від 1 150 ₴…»). */
  summary?: ReactNode;
  /** Помилка кроку або відправки — над кнопкою, дані не губляться. */
  error?: string | null;
  onBack?: () => void;
  primaryLabel?: string;
  onPrimary: () => void;
  loading?: boolean;
  /** Головна дія недоступна (дані кроку не завантажились): кнопка неактивна. */
  primaryDisabled?: boolean;
  primaryType?: 'button' | 'submit';
  /** id форми, якщо кнопка відправляє форму поза нею. */
  form?: string;
  /**
   * Липка панель внизу вікна (типово) чи звичайний блок у кінці кроку. Форми «Авто і контакти» і «Перевірка»
   * довші за екран телефона: липка панель лишала б над собою вузьке «вікно» прокрутки (D-740).
   */
  sticky?: boolean;
};

/**
 * Нижня панель кроку майстра: «Назад» і головна дія.
 * Липка (кроки вибору: філія, послуги, час) — «Далі» видно без прокрутки (AC-M3-17), а на телефоні вона
 * компактна: рядок «Обрано…» 14 px, кнопки 48 px, відступи 8 — разом не вище 96 px (D-741).
 * Нелипка (форма і перевірка) — кнопка в кінці форми, після останнього поля (D-740).
 */
export function WizardBar({
  summary,
  error,
  onBack,
  primaryLabel = 'Далі',
  onPrimary,
  loading,
  primaryDisabled,
  primaryType = 'button',
  form,
  sticky = true,
}: WizardBarProps) {
  const bar = useRef<HTMLDivElement>(null);

  // Елемент, до якого прокручує браузер (фокус з клавіатури, помилка), не має опинитись під липкою панеллю.
  useEffect(() => {
    const el = bar.current;
    if (!sticky || !el) return;
    const root = document.documentElement;
    const sync = () => {
      root.style.scrollPaddingBottom = `${el.offsetHeight}px`;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    // Браузер докручує до самого елемента з фокусом, а в рядку-чекбоксі чи радіо це прихований input угорі рядка —
    // решта рядка (назва, ціна) лишалась під панеллю. Докручуємо весь рядок (<label>) над панеллю (D-751).
    let frame = 0;
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLElement) || el.contains(target)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const row = target.closest('label') ?? target;
        if (row.getBoundingClientRect().bottom > el.getBoundingClientRect().top) {
          row.scrollIntoView({ block: 'nearest' });
        }
      });
    };
    document.addEventListener('focusin', onFocusIn);
    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', onFocusIn);
      cancelAnimationFrame(frame);
      root.style.scrollPaddingBottom = '';
    };
  }, [sticky]);

  // Нелипка панель: помилка над кнопкою зсуває кнопку вниз — прокручуємо, щоб і текст, і кнопка були у вікні.
  useEffect(() => {
    if (sticky || !error) return;
    bar.current?.scrollIntoView({ block: 'nearest' });
  }, [sticky, error]);

  // На телефоні липка панель компактна (md-кнопки 48 px), на lg і в нелипкому варіанті — кнопки 56 px.
  const size = sticky ? 'md' : 'lg';
  const grow = sticky ? 'lg:min-h-14 lg:text-lg' : undefined;
  return (
    <div
      ref={bar}
      data-testid="wizard-bar"
      data-sticky={sticky ? 'true' : 'false'}
      className={cn(
        sticky
          ? 'sticky bottom-0 z-30 -mx-4 mt-8 border-t border-line bg-paper px-4 py-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 lg:pt-4 lg:pb-16'
          : 'mt-6 pb-8 sm:mt-8 lg:pb-16',
      )}
    >
      {summary && (
        <div aria-live="polite" className={sticky ? 'mb-2 text-sm lg:mb-4 lg:text-base' : 'mb-4'}>
          {summary}
        </div>
      )}
      {error && (
        <p
          role="alert"
          className={cn(
            'flex items-start gap-2 font-medium text-danger',
            sticky ? 'mb-2 lg:mb-4' : 'mb-4',
          )}
        >
          <Icon icon={AlertCircle} className="mt-0.5" />
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {onBack && (
          <Button
            variant="secondary"
            size={size}
            className={cn(grow, sticky && 'lg:px-6')}
            onClick={onBack}
          >
            Назад
          </Button>
        )}
        <Button
          size={size}
          type={primaryType}
          form={form}
          className={cn(grow, 'flex-1 sm:flex-none sm:px-12')}
          onClick={primaryType === 'button' ? onPrimary : undefined}
          loading={loading}
          disabled={primaryDisabled}
        >
          {primaryLabel}
        </Button>
      </div>
    </div>
  );
}
