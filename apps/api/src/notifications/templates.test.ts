import { describe, expect, it } from 'vitest';
import {
  bookingCreatedAdmin,
  bookingCreatedCustomer,
  branchShortName,
  escapeHtml,
  formatKyivShort,
  type BookingMail,
} from './templates';

const ORIGIN = 'https://autohex.vercel.app';
/** Пробіли у форматі цін — нерозривні; у перевірках пишемо звичайні. */
const plain = (s: string) => s.replace(new RegExp('[\\u00a0\\u202f]', 'g'), ' ');

const booking = (overrides: Partial<BookingMail> = {}): BookingMail => ({
  id: 'ckbooking1',
  number: 'AH-1042',
  publicToken: 'tok_123',
  startsAt: new Date('2027-01-15T09:30:00+02:00'), // пт
  customerName: 'Олена',
  customerPhone: '+380671234567',
  customerEmail: 'olena@gmail.com',
  carMake: 'Toyota',
  carModel: 'Corolla',
  carYear: 2016,
  carPlate: null,
  comment: 'Стукає спереду <праворуч>',
  estimatedMin: 75,
  services: [
    { name: 'Заміна передніх гальмівних колодок', priceUah: 700, priceType: 'FIXED' },
    { name: 'Заміна моторної оливи і масляного фільтра', priceUah: 450, priceType: 'FROM' },
  ],
  branch: {
    name: 'AutoHex Оболонь',
    city: 'Київ',
    address: 'просп. Степана Бандери, 15',
    phone: '+380441234567',
    email: 'obolon@autohex.local',
    lat: 50.4889,
    lng: 30.4987,
  },
  ...overrides,
});

describe('Шаблони листів M6', () => {
  it('коротка дата й назва філії для теми', () => {
    expect(formatKyivShort(new Date('2027-01-15T09:30:00+02:00'))).toBe('пт 15.01 09:30');
    expect(branchShortName('AutoHex Оболонь')).toBe('Оболонь');
    expect(branchShortName('Позняки')).toBe('Позняки');
  });

  it('AC-M6-01 лист філії: на Branch.email, тема «Нова заявка AH-1042 · Оболонь · пт 15.01 09:30», посилання в адмінку', () => {
    const m = bookingCreatedAdmin(booking(), ORIGIN);
    expect(m.to).toBe('obolon@autohex.local');
    expect(m.subject).toBe('Нова заявка AH-1042 · Оболонь · пт 15.01 09:30');
    const text = plain(m.text);
    expect(text).toContain('Клієнт: Олена');
    expect(text).toContain('Телефон: +380 67 123 45 67');
    expect(text).toContain('Авто: Toyota Corolla, 2016');
    expect(text).toContain('- Заміна передніх гальмівних колодок — 700 ₴');
    expect(text).toContain('- Заміна моторної оливи і масляного фільтра — від 450 ₴');
    expect(text).toContain('Разом: від 1 150 ₴, близько 1 год 15 хв');
    expect(text).toContain(`Заявка в адмінці: ${ORIGIN}/admin/bookings/ckbooking1`);
    expect(m.html).toContain(`href="${ORIGIN}/admin/bookings/ckbooking1"`);
    expect(m.html).toContain('href="tel:+380671234567"');
  });

  it('AC-M6-02 лист клієнту: тема «Ви записані в AutoHex на пт, 15 січня, 09:30», адреса, телефон філії, «Маршрут»', () => {
    const m = bookingCreatedCustomer(booking(), ORIGIN);
    expect(m?.to).toBe('olena@gmail.com');
    expect(m?.subject).toBe('Ви записані в AutoHex на пт, 15 січня, 09:30');
    const text = plain(m?.text ?? '');
    expect(text).toContain('Номер запису AH-1042');
    expect(text).toContain('Адреса: просп. Степана Бандери, 15, Київ');
    expect(text).toContain('Телефон філії: +380 44 123 45 67');
    expect(text).toContain(
      'Маршрут: https://www.google.com/maps/dir/?api=1&destination=50.4889,30.4987',
    );
    expect(text).toContain(`Деталі запису: ${ORIGIN}/booking/success?token=tok_123`);
    expect(m?.html).toContain('>Маршрут</a>');
    // Телефон і email клієнта клієнту не дублюємо.
    expect(text).not.toContain('+380 67 123 45 67');
  });

  it('AC-M6-02 без email клієнта лист клієнту не формується', () => {
    expect(bookingCreatedCustomer(booking({ customerEmail: null }), ORIGIN)).toBeNull();
  });

  it('HTML без зовнішніх зображень і скриптів, дані клієнта екрановані', () => {
    for (const m of [
      bookingCreatedAdmin(booking(), ORIGIN),
      bookingCreatedCustomer(booking(), ORIGIN),
    ]) {
      expect(m?.html).not.toMatch(/<img|<script|url\(|<link/i);
      expect(m?.html).toMatch(/^<!doctype html><html lang="uk">/);
    }
    const admin = bookingCreatedAdmin(booking(), ORIGIN);
    expect(admin.html).toContain('Стукає спереду &lt;праворуч&gt;');
    expect(admin.html).not.toContain('<праворуч>');
    expect(escapeHtml(`"a" & 'b'`)).toBe('&quot;a&quot; &amp; &#39;b&#39;');
  });

  it('без коментаря, email і року — без порожніх рядків «Коментар:» / «Email:»', () => {
    const m = bookingCreatedAdmin(
      booking({ comment: null, customerEmail: null, carYear: null, carPlate: 'AA1234BB' }),
      ORIGIN,
    );
    expect(m.text).not.toContain('Коментар');
    expect(m.text).not.toContain('Email');
    expect(m.text).toContain('Авто: Toyota Corolla, AA1234BB');
  });
});
