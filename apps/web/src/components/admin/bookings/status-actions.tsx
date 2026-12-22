'use client';

import {
  adminBookingMessages,
  apiMessages,
  bookingStatusActionLabels,
  bookingStatusTransitions,
  changedByOtherMessage,
  STATUS_NOTE_MAX,
  statusChangedToast,
  type AdminBooking,
  type BookingStatus,
} from '@autohex/contracts';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { InlineError } from '@/components/ui/inline-error';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api';
import { StatusBadge } from './status-badge';
import { useChangeStatus } from './queries';

type Target = Exclude<BookingStatus, 'NEW'>;

/** Що пояснити, коли статус уже кінцевий. */
const finalText: Partial<Record<BookingStatus, string>> = {
  DONE: 'Заявка виконана. Статус більше не змінюється.',
  CANCELLED: 'Заявку скасовано. Статус більше не змінюється.',
};

/** Помилка зміни статусу: 409/404 — текст з API (що не так), мережа — про інтернет, решта — загальний. */
function changeErrorText(e: unknown): string {
  if (e instanceof ApiRequestError) {
    if (e.code === 'NETWORK') return apiMessages.network;
    if (e.status >= 500) return adminBookingMessages.statusChangeFailed;
    return e.message;
  }
  return adminBookingMessages.statusChangeFailed;
}

/**
 * Статус і кнопки наступних статусів (docs/spec.md, M5): лише дозволені переходи; «Скасувати» —
 * через діалог підтвердження з необов’язковою причиною. Успіх — тост «Статус змінено: …» (4 с).
 * 409 (заявку щойно змінили чи статус кінцевий) — свіжа заявка з сервера і пояснення над кнопками:
 * якщо статус змінив інший адміністратор — «Інший адміністратор уже змінив статус на «…»…».
 */
export function StatusActions({
  booking,
  onStale,
}: {
  booking: AdminBooking;
  /** Перечитати заявку після 409/404; повертає свіжий статус (якщо заявку вдалося отримати). */
  onStale: () => Promise<BookingStatus | undefined>;
}) {
  const toast = useToast();
  const change = useChangeStatus(booking.id);
  const [error, setError] = useState<{ text: string; retry?: Target } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [pendingTarget, setPendingTarget] = useState<Target | null>(null);
  /** Після скасування кнопки «Скасувати» вже немає — фокус переходить на заголовок «Статус» (D-525). */
  const heading = useRef<HTMLHeadingElement>(null);

  const next = bookingStatusTransitions[booking.status].filter(
    (s): s is Target => s !== 'NEW' && s !== 'CANCELLED',
  );
  const canCancel = bookingStatusTransitions[booking.status].includes('CANCELLED');

  const run = (status: Target, note?: string) => {
    setError(null);
    setDialogError(null);
    setPendingTarget(status);
    change.mutate(
      { status, note },
      {
        onSuccess: (b) => {
          setCancelOpen(false);
          setReason('');
          toast(statusChangedToast(b.status));
        },
        onError: (e) => {
          const text = changeErrorText(e);
          const conflict = e instanceof ApiRequestError && (e.status === 409 || e.status === 404);
          if (conflict) {
            setCancelOpen(false);
            setError({ text });
            const before = booking.status;
            // Інший адміністратор устиг змінити статус — кажемо, на який, і просимо вибрати дію ще раз (D-517).
            void onStale().then((fresh) => {
              if (fresh && fresh !== before) setError({ text: changedByOtherMessage(fresh) });
            });
            return;
          }
          if (cancelOpen) setDialogError(text);
          else setError({ text, retry: status });
        },
      },
    );
  };

  return (
    <section
      aria-labelledby="status-title"
      className="flex flex-col gap-4 rounded-md border border-line bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          ref={heading}
          id="status-title"
          tabIndex={-1}
          className="text-lg font-semibold focus:outline-none lg:text-xl"
        >
          Статус
        </h2>
        <StatusBadge status={booking.status} />
      </div>

      {error && (
        <InlineError
          message={error.text}
          onRetry={error.retry ? () => error.retry && run(error.retry) : undefined}
          retrying={change.isPending}
          retryingText="Зберігаємо…"
        />
      )}

      {finalText[booking.status] ? (
        <p className="text-ink-muted">{finalText[booking.status]}</p>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-4">
          {next.map((s) => (
            <Button
              key={s}
              variant="primary"
              loading={change.isPending && pendingTarget === s}
              loadingText="Зберігаємо…"
              disabled={change.isPending && pendingTarget !== s}
              onClick={() => run(s)}
              className="w-full sm:w-auto"
            >
              {bookingStatusActionLabels[s]}
            </Button>
          ))}
          {canCancel && (
            <Button
              variant="secondary"
              disabled={change.isPending}
              onClick={() => {
                setDialogError(null);
                setCancelOpen(true);
              }}
              className="w-full sm:w-auto"
            >
              {bookingStatusActionLabels.CANCELLED}
            </Button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Скасувати заявку ${booking.number}?`}
        description="Час звільниться для запису на сайті. Клієнт не отримає повідомлення сам — зателефонуйте йому."
        confirmLabel="Скасувати заявку"
        cancelLabel="Не скасовувати"
        confirming={change.isPending && pendingTarget === 'CANCELLED'}
        onConfirm={() => run('CANCELLED', reason)}
        error={dialogError}
        fallbackFocus={heading}
      >
        <Textarea
          label="Причина"
          optional
          rows={3}
          maxLength={STATUS_NOTE_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Напр., клієнт передумав"
        />
      </ConfirmDialog>
    </section>
  );
}
