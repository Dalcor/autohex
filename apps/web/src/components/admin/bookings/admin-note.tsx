'use client';

import { ADMIN_NOTE_MAX, adminBookingMessages, apiMessages } from '@autohex/contracts';
import { AlertCircle, CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/textarea';
import { ApiRequestError } from '@/lib/api';
import { useUpdateBooking } from './queries';

/** Пауза після останньої літери, після якої нотатка зберігається (AC-M5-08). */
export const NOTE_AUTOSAVE_MS = 1000;

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

function saveErrorText(e: unknown): string {
  if (e instanceof ApiRequestError && e.code === 'NETWORK') return apiMessages.network;
  if (e instanceof ApiRequestError && e.status < 500 && e.fields.adminNote)
    return e.fields.adminNote;
  return adminBookingMessages.noteSaveFailed;
}

/**
 * Нотатка адміністратора з автозбереженням (docs/spec.md, M5): через 1 с після останньої літери
 * (або одразу, коли поле втрачає фокус) — PATCH і «Збережено». Відповідь застарілого запиту
 * не перекриває новіший текст; помилка — під полем з «Зберегти ще раз», текст лишається в полі.
 */
export function AdminNote({ bookingId, initial }: { bookingId: string; initial: string | null }) {
  const update = useUpdateBooking(bookingId);
  const [value, setValue] = useState(initial ?? '');
  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);
  /** Останній збережений текст і номер останнього запиту — щоб старі відповіді не міняли стан. */
  const saved = useRef(initial ?? '');
  const seq = useRef(0);
  const latest = useRef(initial ?? '');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const save = (text: string) => {
    clearTimeout(timer.current);
    if (text === saved.current) {
      setState((s) => (s === 'dirty' ? 'idle' : s));
      return;
    }
    const id = ++seq.current;
    setState('saving');
    setError(null);
    update.mutate(
      { adminNote: text },
      {
        onSuccess: () => {
          saved.current = text;
          // Поки йшов запит, адміністратор міг дописати: тоді стан лишається «є незбережене».
          if (id === seq.current && text === latest.current) setState('saved');
        },
        onError: (e) => {
          if (id !== seq.current) return;
          setState('error');
          setError(saveErrorText(e));
        },
      },
    );
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  const onChange = (text: string) => {
    setValue(text);
    latest.current = text;
    setState('dirty');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(text), NOTE_AUTOSAVE_MS);
  };

  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4 sm:p-6">
      <Textarea
        label="Нотатка адміністратора"
        hint="Бачать лише адміністратори. Зберігається сама."
        rows={4}
        maxLength={ADMIN_NOTE_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (state === 'dirty') save(value);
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
        {state === 'error' && error && (
          <>
            <p className="flex items-start gap-1 text-sm font-medium text-danger">
              <Icon icon={AlertCircle} size="sm" className="mt-0.5" />
              {error}
            </p>
            <Button variant="secondary" onClick={() => save(value)}>
              Зберегти ще раз
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
