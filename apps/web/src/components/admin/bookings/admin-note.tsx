'use client';

import {
  ADMIN_NOTE_MAX,
  adminBookingMessages,
  apiMessages,
  type AdminBooking,
} from '@autohex/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/textarea';
import { API_BASE, apiFetch, ApiRequestError } from '@/lib/api';
import { adminBookingKey, adminBookingsKey } from './queries';

/** Пауза після останньої літери, після якої нотатка зберігається (AC-M5-08). */
export const NOTE_AUTOSAVE_MS = 1000;

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

function saveErrorText(e: unknown): string {
  if (e instanceof ApiRequestError && e.code === 'NETWORK') return apiMessages.network;
  if (e instanceof ApiRequestError && e.status < 500 && e.fields.adminNote)
    return e.fields.adminNote;
  return adminBookingMessages.noteSaveFailed;
}

function notePath(id: string): string {
  return `/admin/bookings/${encodeURIComponent(id)}`;
}

/**
 * Нотатка адміністратора з автозбереженням (docs/spec.md, M5): через 1 с після останньої літери
 * (або одразу, коли поле втрачає фокус) — PATCH і «Збережено».
 * Запити йдуть строго по черзі (D-518): поки один у дорозі, наступний чекає й відправляє вже
 * найсвіжіший текст — тож на сервері не може «перемогти» старіша версія. Якщо адміністратор
 * іде зі сторінки до збереження, незбережений текст відправляється запитом з `keepalive`.
 * Помилка — замість підказки під полем, з «Зберегти ще раз»; текст лишається в полі.
 */
export function AdminNote({ bookingId, initial }: { bookingId: string; initial: string | null }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(initial ?? '');
  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);
  /** Текст, що вже є на сервері; останній введений; чи йде запит; чи треба ще один після нього. */
  const saved = useRef(initial ?? '');
  const latest = useRef(initial ?? '');
  const busy = useRef(false);
  /** Запит, що зараз у дорозі: збереження при виході чекає на нього, щоб не обігнати. */
  const inflight = useRef<Promise<unknown>>(Promise.resolve());
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = async (): Promise<void> => {
    clearTimeout(timer.current);
    if (busy.current) {
      again.current = true;
      return;
    }
    const text = latest.current;
    if (text === saved.current) {
      setState((s) => (s === 'dirty' ? 'idle' : s));
      return;
    }
    busy.current = true;
    again.current = false;
    setState('saving');
    setError(null);
    try {
      const request = apiFetch<AdminBooking>(notePath(bookingId), {
        method: 'PATCH',
        body: JSON.stringify({ adminNote: text }),
      });
      inflight.current = request.catch(() => undefined);
      const b = await request;
      saved.current = text;
      queryClient.setQueryData(adminBookingKey(bookingId), b);
      void queryClient.invalidateQueries({ queryKey: adminBookingsKey });
      busy.current = false;
      if (again.current || latest.current !== text) {
        // Поки йшов запит, адміністратор дописав — відправляємо свіжий текст одразу після.
        if (again.current) return flush();
        setState('dirty');
        return;
      }
      setState('saved');
    } catch (e) {
      busy.current = false;
      again.current = false;
      setState('error');
      setError(saveErrorText(e));
    }
  };

  // Вихід зі сторінки до збереження: відправити останній текст, щоб він не загубився.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (latest.current === saved.current) return;
      const text = latest.current;
      void inflight.current
        .then(() =>
          fetch(`${API_BASE}${notePath(bookingId)}`, {
            method: 'PATCH',
            keepalive: true,
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ adminNote: text }),
          }),
        )
        .then((res) => {
          if (res.ok) void queryClient.invalidateQueries({ queryKey: adminBookingKey(bookingId) });
        })
        .catch(() => undefined);
    },
    [bookingId, queryClient],
  );

  const onChange = (text: string) => {
    setValue(text);
    latest.current = text;
    if (!busy.current) setState('dirty');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), NOTE_AUTOSAVE_MS);
  };

  const failed = state === 'error' && error;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4 sm:p-6">
      <Textarea
        label="Нотатка адміністратора"
        hint={failed ? undefined : 'Бачать лише адміністратори. Зберігається сама.'}
        error={failed ? error : undefined}
        rows={4}
        maxLength={ADMIN_NOTE_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (latest.current !== saved.current && state !== 'error') void flush();
        }}
        placeholder="Напр., клієнт привезе свої колодки"
      />
      <div aria-live="polite" className="flex flex-wrap items-center gap-4 empty:-mt-2">
        {state === 'saving' && <p className="text-sm text-ink-muted">Зберігаємо…</p>}
        {state === 'saved' && (
          <p className="flex items-center gap-1 text-sm font-semibold text-success">
            <Icon icon={CircleCheck} size="sm" />
            Збережено
          </p>
        )}
        {failed && (
          <Button variant="secondary" onClick={() => void flush()}>
            Зберегти ще раз
          </Button>
        )}
      </div>
    </div>
  );
}
