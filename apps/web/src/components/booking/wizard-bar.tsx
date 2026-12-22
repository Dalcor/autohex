'use client';

import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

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
};

/**
 * Нижня панель кроку майстра: «Назад» і головна дія. Липка внизу вікна на всіх ширинах, щоб
 * «Далі» було видно без прокрутки (AC-M3-17), навіть коли крок довший за екран (прайс послуг).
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
}: WizardBarProps) {
  return (
    <div
      data-testid="wizard-bar"
      className="sticky bottom-0 z-30 -mx-4 mt-8 border-t border-line bg-paper px-4 pt-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 lg:pb-16"
    >
      {summary && (
        <div aria-live="polite" className="mb-4">
          {summary}
        </div>
      )}
      {error && (
        <p role="alert" className="mb-4 flex items-start gap-2 font-medium text-danger">
          <Icon icon={AlertCircle} className="mt-0.5" />
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {onBack && (
          <Button variant="secondary" size="lg" onClick={onBack}>
            Назад
          </Button>
        )}
        <Button
          size="lg"
          type={primaryType}
          form={form}
          className="flex-1 sm:flex-none sm:px-12"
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
