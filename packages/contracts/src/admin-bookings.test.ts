import { describe, expect, it } from 'vitest';
import {
  adminBookingsQuerySchema,
  canChangeStatus,
  changeBookingStatusSchema,
  finalStatusMessage,
  isFinalStatus,
  updateAdminBookingSchema,
} from './admin-bookings';
import { bookingStatuses } from './bookings';

describe('переходи статусів (M5)', () => {
  it('AC-M5-06 «Виконана» і «Скасована» — кінцеві, з них переходів немає', () => {
    for (const to of bookingStatuses) {
      expect(canChangeStatus('DONE', to)).toBe(false);
      expect(canChangeStatus('CANCELLED', to)).toBe(false);
    }
    expect(isFinalStatus('DONE')).toBe(true);
    expect(finalStatusMessage('DONE')).toBe('Заявку зі статусом „Виконана“ не можна змінити.');
  });

  it('дозволено лише нова → підтверджена → в роботі → виконана і скасування з активних', () => {
    expect(canChangeStatus('NEW', 'CONFIRMED')).toBe(true);
    expect(canChangeStatus('CONFIRMED', 'IN_PROGRESS')).toBe(true);
    expect(canChangeStatus('IN_PROGRESS', 'DONE')).toBe(true);
    expect(canChangeStatus('NEW', 'CANCELLED')).toBe(true);
    expect(canChangeStatus('IN_PROGRESS', 'CANCELLED')).toBe(true);
    expect(canChangeStatus('NEW', 'DONE')).toBe(false);
    expect(canChangeStatus('NEW', 'IN_PROGRESS')).toBe(false);
    expect(canChangeStatus('CONFIRMED', 'NEW')).toBe(false);
  });
});

describe('квері списку заявок', () => {
  it('за замовчуванням — сторінка 1 по 20, нові вгорі, усі статуси', () => {
    expect(adminBookingsQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: 20,
      sort: '-createdAt',
    });
  });

  it('status через кому, порожні параметри відкидаються', () => {
    const q = adminBookingsQuerySchema.parse({
      status: 'NEW,CONFIRMED,NEW',
      branch: 'pozniaky',
      q: ' 4567 ',
      dateFrom: '',
      page: '3',
    });
    expect(q).toMatchObject({
      status: ['NEW', 'CONFIRMED'],
      branch: 'pozniaky',
      q: '4567',
      page: 3,
    });
    expect(q.dateFrom).toBeUndefined();
  });

  it('невідомий статус, дата «по» раніше «з» — помилка українською', () => {
    expect(adminBookingsQuerySchema.safeParse({ status: 'OPEN' }).success).toBe(false);
    const r = adminBookingsQuerySchema.safeParse({ dateFrom: '2027-01-14', dateTo: '2027-01-13' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Дата «по» має бути не раніше дати «з»');
  });
});

describe('тіла змін заявки', () => {
  it('«Нова» проходить схему (409 дає перевірка переходу); порожня причина → без причини', () => {
    expect(changeBookingStatusSchema.safeParse({ status: 'NEW' }).success).toBe(true);
    expect(canChangeStatus('CONFIRMED', 'NEW')).toBe(false);
    expect(changeBookingStatusSchema.parse({ status: 'CANCELLED', note: '  ' })).toEqual({
      status: 'CANCELLED',
    });
  });

  it('AC-M5-08 нотатка: порожня → null, текст — як є, понад 1000 символів — помилка', () => {
    expect(updateAdminBookingSchema.parse({ adminNote: '' })).toEqual({ adminNote: null });
    expect(updateAdminBookingSchema.parse({ adminNote: 'Свої колодки ' })).toEqual({
      adminNote: 'Свої колодки ',
    });
    expect(updateAdminBookingSchema.safeParse({ adminNote: 'а'.repeat(1001) }).success).toBe(false);
    expect(updateAdminBookingSchema.safeParse({}).success).toBe(false);
  });
});
