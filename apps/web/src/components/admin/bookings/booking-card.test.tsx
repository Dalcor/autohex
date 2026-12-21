import type { AdminBooking } from '@autohex/contracts';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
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
    wrap(<StatusActions booking={booking()} onStale={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Скасувати' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));
    expect(await screen.findByText('Статус змінено: Підтверджена')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      '/api/admin/bookings/b1/status',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'CONFIRMED' }) }),
    );
  });

  it('AC-M5-06 заявка «Виконана» — кнопок зміни статусу немає', () => {
    wrap(<StatusActions booking={booking({ status: 'DONE' })} onStale={() => undefined} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('Заявка виконана. Статус більше не змінюється.')).toBeInTheDocument();
  });

  it('кнопки — лише дозволені переходи: «Підтверджена» → «Взяти в роботу» і «Скасувати»', () => {
    wrap(<StatusActions booking={booking({ status: 'CONFIRMED' })} onStale={() => undefined} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Взяти в роботу',
      'Скасувати',
    ]);
  });

  it('409 від API — текст з API над кнопками і свіжа заявка (onStale)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(409, {
          code: 'CONFLICT',
          message: 'Заявка вже має статус „Підтверджена“. Оновіть сторінку.',
        }),
      ),
    );
    const onStale = vi.fn();
    wrap(<StatusActions booking={booking()} onStale={onStale} />);
    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Заявка вже має статус „Підтверджена“. Оновіть сторінку.',
    );
    expect(onStale).toHaveBeenCalled();
  });
});
