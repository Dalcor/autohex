import type { AdminBooking } from '@autohex/contracts';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeQueryClient } from '@/components/providers/query-provider';
import { ToastProvider } from '@/components/ui/toast';
import { AdminNote, NOTE_AUTOSAVE_MS } from './admin-note';
import { StatusActions } from './status-actions';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const booking = (over: Partial<AdminBooking> = {}): AdminBooking => ({
  id: 'b1',
  number: 'AH-1',
  status: 'NEW',
  startsAt: '2027-01-14T10:00:00+02:00',
  createdAt: '2027-01-13T09:00:00+02:00',
  updatedAt: '2027-01-13T09:00:00+02:00',
  branch: {
    slug: 'obolon',
    name: 'AutoHex Оболонь',
    city: 'Київ',
    address: 'просп. Степана Бандери, 15',
    phone: '+380443341290',
  },
  customer: { name: 'Олена', phone: '+380671234567', email: null },
  car: { make: 'Toyota', model: 'Corolla', year: 2016, plate: null },
  comment: null,
  adminNote: null,
  estimatedUah: 700,
  estimatedMin: 45,
  services: [{ name: 'Заміна передніх гальмівних колодок', priceUah: 700, priceType: 'FIXED' }],
  history: [],
  ...over,
});

function wrap(ui: React.ReactNode) {
  return render(
    <QueryClientProvider client={makeQueryClient()}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Картка заявки в адмінці', () => {
  it('AC-M5-08 нотатка зберігається через 1 с після останньої літери і показує «Збережено»', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetch = vi.fn(async (_url: string, init?: RequestInit) =>
      json(200, booking({ adminNote: JSON.parse(String(init?.body)).adminNote })),
    );
    vi.stubGlobal('fetch', fetch);
    wrap(<AdminNote bookingId="b1" initial={null} />);
    const note = screen.getByLabelText('Нотатка адміністратора');
    fireEvent.change(note, { target: { value: 'Клієнт привезе' } });
    await act(() => vi.advanceTimersByTimeAsync(500));
    fireEvent.change(note, { target: { value: 'Клієнт привезе свої колодки' } });
    await act(() => vi.advanceTimersByTimeAsync(NOTE_AUTOSAVE_MS - 100));
    expect(fetch).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(await screen.findByText('Збережено')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/admin/bookings/b1');
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ adminNote: 'Клієнт привезе свої колодки' }),
    });
  });

  it('AC-M5-05 «Підтвердити» → PATCH …/status і тост «Статус змінено: Підтверджена»', async () => {
    const fetch = vi.fn(async () => json(200, booking({ status: 'CONFIRMED' })));
    vi.stubGlobal('fetch', fetch);
    wrap(<StatusActions booking={booking()} onStale={async () => undefined} />);
    expect(screen.getByRole('button', { name: 'Скасувати' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));
    expect(await screen.findByText('Статус змінено: Підтверджена')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      '/api/admin/bookings/b1/status',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'CONFIRMED' }) }),
    );
  });

  it('AC-M5-06 заявка «Виконана» — кнопок зміни статусу немає', () => {
    wrap(<StatusActions booking={booking({ status: 'DONE' })} onStale={async () => undefined} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('Заявка виконана. Статус більше не змінюється.')).toBeInTheDocument();
  });

  it('кнопки — лише дозволені переходи: «Підтверджена» → «Взяти в роботу» і «Скасувати»', () => {
    wrap(
      <StatusActions booking={booking({ status: 'CONFIRMED' })} onStale={async () => undefined} />,
    );
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Взяти в роботу',
      'Скасувати',
    ]);
  });

  it('409: інший адміністратор уже змінив статус — пояснення зі свіжим статусом, кнопки за ним (design M5 3)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(409, {
          code: 'CONFLICT',
          message: 'Заявку зі статусом „В роботі“ не можна перевести в „Підтверджена“.',
        }),
      ),
    );
    const onStale = vi.fn(async () => 'IN_PROGRESS' as const);
    wrap(<StatusActions booking={booking()} onStale={onStale} />);
    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Інший адміністратор уже змінив статус на «В роботі». Перевірте і виберіть дію ще раз.',
      ),
    );
    expect(onStale).toHaveBeenCalled();
  });

  it('409, а статус не змінився — лишається текст з API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(409, { code: 'CONFLICT', message: 'Пояснення з API.' })),
    );
    wrap(<StatusActions booking={booking()} onStale={async () => 'NEW'} />);
    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Пояснення з API.');
  });

  it('нотатка: запити йдуть по черзі — другий чекає перший і несе найсвіжіший текст (reviewer M5 1)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const releases: (() => void)[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const fetch = vi.fn((_url: string, init?: RequestInit) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      const note = JSON.parse(String(init?.body)).adminNote as string;
      return new Promise<Response>((resolve) => {
        releases.push(() => {
          inFlight -= 1;
          resolve(json(200, booking({ adminNote: note })));
        });
      });
    });
    vi.stubGlobal('fetch', fetch);
    wrap(<AdminNote bookingId="b1" initial={null} />);
    const note = screen.getByLabelText('Нотатка адміністратора');
    fireEvent.change(note, { target: { value: 'Перша' } });
    await act(() => vi.advanceTimersByTimeAsync(NOTE_AUTOSAVE_MS + 10));
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.change(note, { target: { value: 'Друга' } });
    await act(() => vi.advanceTimersByTimeAsync(NOTE_AUTOSAVE_MS + 10));
    fireEvent.change(note, { target: { value: 'Третя' } });
    await act(() => vi.advanceTimersByTimeAsync(NOTE_AUTOSAVE_MS + 10));
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => releases[0]?.());
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]?.[1]?.body).toBe(JSON.stringify({ adminNote: 'Третя' }));
    await act(async () => releases[1]?.());
    expect(await screen.findByText('Збережено')).toBeInTheDocument();
    expect(maxInFlight).toBe(1);
  });

  it('нотатка: вихід зі сторінки до збереження — текст однаково відправляється (reviewer M5 2)', async () => {
    const fetch = vi.fn(async (_url: string, init?: RequestInit) =>
      json(200, booking({ adminNote: JSON.parse(String(init?.body)).adminNote })),
    );
    vi.stubGlobal('fetch', fetch);
    const view = wrap(<AdminNote bookingId="b1" initial={null} />);
    fireEvent.change(screen.getByLabelText('Нотатка адміністратора'), {
      target: { value: 'Не загубити' },
    });
    view.unmount();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      method: 'PATCH',
      keepalive: true,
      body: JSON.stringify({ adminNote: 'Не загубити' }),
    });
  });

  it('нотатка: помилка збереження — замість підказки під полем, текст лишається (design M5 9)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(500, { code: 'INTERNAL', message: 'x' })),
    );
    wrap(<AdminNote bookingId="b1" initial={null} />);
    const note = screen.getByLabelText('Нотатка адміністратора');
    fireEvent.change(note, { target: { value: 'Текст' } });
    fireEvent.blur(note);
    expect(await screen.findByRole('button', { name: 'Зберегти ще раз' })).toBeInTheDocument();
    expect(screen.queryByText('Бачать лише адміністратори. Зберігається сама.')).toBeNull();
    expect(note).toHaveAttribute('aria-invalid', 'true');
    expect(note).toHaveValue('Текст');
  });
});
