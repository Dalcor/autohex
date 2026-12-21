import { describe, expect, it } from 'vitest';
import {
  apiQuery,
  bookingsHref,
  bookingsTabTitle,
  filtersSearch,
  bookingHref,
  formatDateTime,
  listHref,
  splitServicesSummary,
  formatVisitShort,
  hasNarrowingFilters,
  parseFilters,
} from './admin-bookings';

describe('фільтри списку заявок в адресі', () => {
  it('за замовчуванням — «Нові», сторінка 1; зламані значення ігноруються', () => {
    expect(parseFilters(new URLSearchParams(''))).toEqual({
      status: 'NEW',
      branch: null,
      from: null,
      to: null,
      q: '',
      page: 1,
    });
    expect(
      parseFilters(new URLSearchParams('status=OPEN&page=-2&from=2027-02-30&to=abc')),
    ).toMatchObject({ status: 'NEW', page: 1, from: null, to: null });
  });

  it('AC-M5-03 філія лишається в адресі: посилання можна переслати', () => {
    const f = parseFilters(new URLSearchParams('branch=pozniaky'));
    expect(bookingsHref(f)).toBe('/admin/bookings?branch=pozniaky');
    expect(apiQuery(f)).toBe('?status=NEW&branch=pozniaky&page=1&pageSize=20&sort=-createdAt');
  });

  it('AC-M5-10 перехід сторінками зберігає фільтри, зміна фільтра — на першу сторінку', () => {
    const f = parseFilters(new URLSearchParams('status=all&branch=obolon&q=4567&page=2'));
    expect(bookingsHref(f, { page: 3 })).toBe(
      '/admin/bookings?status=all&branch=obolon&q=4567&page=3',
    );
    expect(bookingsHref(f, { branch: 'teremky' })).toBe(
      '/admin/bookings?status=all&branch=teremky&q=4567',
    );
    expect(apiQuery(f)).toBe('?branch=obolon&q=4567&page=2&pageSize=20&sort=-createdAt');
    expect(filtersSearch({ ...f, status: 'NEW', branch: null, q: '', page: 1 })).toBe('');
    expect(hasNarrowingFilters(f)).toBe(true);
  });
});

describe('формат адмінки', () => {
  it('AC-M5-01 час візиту в списку — «чт 14.01 10:00» за Києвом', () => {
    expect(formatVisitShort('2027-01-14T08:00:00Z')).toBe('чт 14.01 10:00');
  });

  it('дата й час у картці й історії — один формат; рік лише не поточний', () => {
    const now = new Date('2027-01-13T09:10:00+02:00');
    expect(formatDateTime('2027-01-13T09:10:00+02:00', now)).toBe('ср, 13 січня, 09:10');
    expect(formatDateTime('2026-12-21T23:35:00+02:00', now)).toBe('пн, 21 грудня 2026, 23:35');
  });

  it('«Усі заявки» з картки повертає до тих самих фільтрів і сторінки', () => {
    const f = parseFilters(new URLSearchParams('branch=pozniaky&page=2'));
    const href = bookingHref('b1', f);
    expect(href).toBe('/admin/bookings/b1?list=branch%3Dpozniaky%26page%3D2');
    const list = new URL(href, 'http://x').searchParams.get('list');
    expect(listHref(list)).toBe('/admin/bookings?branch=pozniaky&page=2');
    expect(listHref('evil=1&status=DONE')).toBe('/admin/bookings?status=DONE');
    expect(listHref(null)).toBe('/admin/bookings');
  });

  it('AC-M5-02 заголовок вкладки — «(3) AutoHex Адмінка», без нових — звичайний', () => {
    expect(bookingsTabTitle(3)).toBe('(3) AutoHex Адмінка');
    expect(bookingsTabTitle(0)).toBe('Заявки · AutoHex Адмінка');
  });
});

describe('splitServicesSummary', () => {
  it('«+N» відокремлюється від назви першої послуги', () => {
    expect(splitServicesSummary('Заміна моторної оливи і масляного фільтра +1')).toEqual({
      first: 'Заміна моторної оливи і масляного фільтра',
      more: '+1',
    });
    expect(splitServicesSummary('Розвал-сходження 3D')).toEqual({
      first: 'Розвал-сходження 3D',
      more: null,
    });
  });
});
