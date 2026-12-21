'use client';

import { AlertDialog } from 'radix-ui';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Button } from './button';
import { InlineError } from './inline-error';

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Питання-заголовок: «Скасувати заявку AH-12?». */
  title: string;
  /** Що станеться — одне-два речення. */
  description: ReactNode;
  /** Додаткові поля (напр. причина скасування). */
  children?: ReactNode;
  /** Дієслово дії: «Скасувати заявку». */
  confirmLabel: string;
  /** Відмова: «Не скасовувати». */
  cancelLabel: string;
  onConfirm: () => void;
  /** Запит іде: кнопка дії — «Зберігаємо…», закрити діалог не можна. */
  confirming?: boolean;
  confirmingText?: string;
  /** Помилка дії — над кнопками, введене лишається. */
  error?: string | null;
  /**
   * Куди перевести фокус, коли діалог закрито після підтвердження (дія могла прибрати кнопку-відкривач,
   * напр. «Скасувати» в уже скасованій заявці) або відкривача більше немає. Зазвичай — заголовок розділу
   * з `tabIndex={-1}`. Без неї — фокус на відкривач, якщо він ще є.
   */
  fallbackFocus?: RefObject<HTMLElement | null>;
};

/**
 * Підтвердження незворотної дії (Radix AlertDialog): затемнення `ink/60` і рамка, без тіні (docs/design.md, 2).
 * Фокус — на «Не скасовувати»: випадковий Enter нічого не ламає. На 360 px — панель унизу екрана,
 * кнопки на всю ширину; від 640 px — вікно по центру.
 * Діалог керується `open` без `AlertDialog.Trigger`, тож Radix не знає, куди повернути фокус: компонент
 * запам’ятовує елемент, з якого діалог відкрили, і після закриття (Escape, відмова) повертає фокус на нього (WCAG 2.4.3).
 * Після підтвердження (діалог закрив власник, а не користувач) чи коли відкривача вже немає — на `fallbackFocus` (D-525).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  confirming = false,
  confirmingText = 'Зберігаємо…',
  error,
  fallbackFocus,
}: ConfirmDialogProps) {
  /** Елемент, що мав фокус до відкриття (зазвичай кнопка, яка відкрила діалог). */
  const returnFocus = useRef<HTMLElement | null>(null);
  /** Користувач сам закрив діалог (Escape, «Не скасовувати») — тоді відкривач на місці і фокус іде на нього. */
  const dismissed = useRef(false);

  // Діалог закрився: повернути фокус. Ефект іде вже після того, як вміст діалогу й пастка фокусу прибрані,
  // тож фокус не перехоплюється назад.
  useEffect(() => {
    if (open) {
      dismissed.current = false;
      return;
    }
    const opener = returnFocus.current;
    const wasDismissed = dismissed.current;
    returnFocus.current = null;
    dismissed.current = false;
    const fallback = fallbackFocus?.current;
    if (wasDismissed && opener?.isConnected) opener.focus();
    else if (fallback?.isConnected) fallback.focus();
    else if (opener?.isConnected) opener.focus();
  }, [open, fallbackFocus]);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (confirming) return;
        if (!next) dismissed.current = true;
        onOpenChange(next);
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-ink/60" />
        <AlertDialog.Content
          onOpenAutoFocus={() => {
            // Викликається до того, як Radix перенесе фокус у діалог: activeElement — ще кнопка-відкривач.
            const active = document.activeElement;
            returnFocus.current =
              active instanceof HTMLElement && active !== document.body ? active : null;
          }}
          // Фокус повертає ефект нижче; тут лише не даємо Radix кинути його на body (тригера в нього немає).
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col gap-4 overflow-y-auto rounded-t-lg border border-ink bg-surface p-4 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg sm:p-6"
        >
          <AlertDialog.Title className="text-lg leading-snug font-semibold lg:text-xl">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="text-base text-ink-muted">
            {description}
          </AlertDialog.Description>
          {children}
          {error && <InlineError message={error} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-4">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary" disabled={confirming} className="w-full sm:w-auto">
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            {/* Не AlertDialog.Action: він закриває діалог одразу, а нам треба дочекатися відповіді API. */}
            <Button
              variant="dark"
              loading={confirming}
              loadingText={confirmingText}
              onClick={onConfirm}
              className="w-full sm:w-auto"
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
