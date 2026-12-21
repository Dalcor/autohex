import { describe, expect, it } from 'vitest';
import {
  bookingCreatedAdmin,
  bookingCreatedCustomer,
  branchShortName,
  escapeHtml,
  PRICE_NOTE,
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
    expect(text).toContain(`Відкрити заявку: ${ORIGIN}/admin/bookings/ckbooking1`);
    expect(m.html).toContain(`href="${ORIGIN}/admin/bookings/ckbooking1"`);
    expect(m.html).toContain('href="tel:+380671234567"');
    // Кнопка — під даними клієнта, до прайсу (ближче до першого екрана на 360 px).
    expect(m.html.indexOf('Відкрити заявку')).toBeLessThan(m.html.indexOf('Заміна передніх'));
    // Адміністратору примітка про запчастини не потрібна.
    expect(m.text).not.toContain(PRICE_NOTE);
  });

  it('AC-M6-02 лист клієнту: тема «Ви записані в AutoHex на пт, 15 січня, 09:30», адреса, телефон філії, «Маршрут»', () => {
    const m = bookingCreatedCustomer(booking(), ORIGIN);
    expect(m?.to).toBe('olena@gmail.com');
    expect(m?.subject).toBe('Ви записані в AutoHex на пт, 15 січня, 09:30');
    const text = plain(m?.text ?? '');
    const html = m?.html ?? '';
    expect(text).toContain('Номер запису AH-1042');
    expect(text).toContain('Адреса: просп. Степана Бандери, 15, Київ');
    expect(text).toContain(
      'Щоб перенести чи скасувати запис, зателефонуйте у філію: +380 44 123 45 67.',
    );
    expect(text).toContain(
      'Маршрут: https://www.google.com/maps/dir/?api=1&destination=50.4889,30.4987',
    );
    expect(text).toContain(
      'Разом: від 1 150 ₴, близько 1 год 15 хв\nЦіна роботи, запчастини окремо.',
    );
    expect(text).toContain(`Переглянути запис: ${ORIGIN}/booking/success?token=tok_123`);
    expect(text).not.toContain('Деталі запису');
    // Кнопки-таблиці: «Переглянути запис» (заливка) і «Маршрут» (контур).
    expect(html).toMatch(
      /<td style="background:#FFC21A;border-radius:8px"><a [^>]*>Переглянути запис<\/a>/,
    );
    expect(html).toMatch(
      /<td style="border:2px solid #16181B;border-radius:8px"><a href="https:\/\/www\.google\.com\/maps\/dir\/[^"]*"[^>]*>Маршрут<\/a>/,
    );
    expect(html).toContain(PRICE_NOTE);
    // Телефон філії — один раз і як tel:, дата й філія — один раз (підзаголовок).
    expect(html.match(/\+380 44 123 45 67/g)).toHaveLength(1);
    expect(html).toContain('href="tel:+380441234567"');
    expect(html.match(/пт, 15 січня, 09:30/g)).toHaveLength(2); // <title> і підзаголовок
    expect(html.match(/AutoHex Оболонь/g)).toHaveLength(1);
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
    const evil = booking({
      customerName: '<b>"Олена"</b>',
      carMake: 'Toyota<script>',
      carModel: "Corolla'",
      services: [{ name: 'Огляд <i>', priceUah: 0, priceType: 'FIXED' }],
      branch: { ...booking().branch, name: 'AutoHex <Оболонь>', address: 'вул. "Тест" & Ко' },
    });
    for (const m of [bookingCreatedAdmin(evil, ORIGIN), bookingCreatedCustomer(evil, ORIGIN)]) {
      const html = m?.html ?? '';
      expect(html).not.toMatch(/<b>|<script>|<i>|<Оболонь>|"Тест"/);
    }
    const admin = bookingCreatedAdmin(evil, ORIGIN);
    expect(admin.html).toContain('&lt;b&gt;&quot;Олена&quot;&lt;/b&gt;');
    expect(admin.html).toContain('Toyota&lt;script&gt; Corolla&#39;');
    expect(admin.html).toContain('Огляд &lt;i&gt;');
    expect(admin.html).toContain('Стукає спереду &lt;праворуч&gt;');
    expect(admin.html).not.toContain('<праворуч>');
    expect(escapeHtml(`"a" & 'b'`)).toBe('&quot;a&quot; &amp; &#39;b&#39;');
  });

  it('переноси рядків у коментарі клієнта зберігаються в HTML (<br>) і в тексті', () => {
    const m = bookingCreatedAdmin(booking({ comment: 'Стукає спереду.\nІнколи <гуде>.' }), ORIGIN);
    expect(m.html).toContain('Стукає спереду.<br>Інколи &lt;гуде&gt;.');
    expect(m.text).toContain('Коментар: Стукає спереду.\nІнколи <гуде>.');
  });

  it('HTML без жовтої смуги; ширина картки — і через max-width, і через MSO-контейнер для Outlook', () => {
    const html = bookingCreatedAdmin(booking(), ORIGIN).html;
    expect(html).not.toContain('border-top:8px');
    expect(html).toContain('max-width:560px');
    expect(html).toContain('<!--[if mso]><table role="presentation" width="560"');
  });

  it('коло 3: довгі значення переносяться, телефон клієнта — крупне tel:-посилання, вузький пробіл перед «₴»', () => {
    const long = booking({ customerEmail: 'o.kovalenko1985.very.long.address@gmail.com' });
    const admin = bookingCreatedAdmin(long, ORIGIN).html;
    // Комірка значення переносить неподільні рядки (email, адреса) — лист не ширший за 360 px.
    expect(admin).toContain('overflow-wrap:anywhere;word-wrap:break-word;word-break:break-word');
    expect(admin).toMatch(
      /<table role="presentation" width="100%"[^>]*><tr><td[^>]*white-space:nowrap">Коли/,
    );
    // Телефон — головна дія філії: 20 px, padding 8 px → зона ≥ 44 px.
    expect(admin).toMatch(
      /<a href="tel:\+380671234567" style="display:inline-block;padding:8px 0;font-size:20px;line-height:30px;[^"]*">\+380 67 123 45 67<\/a>/,
    );
    // «Разом від 1 150 ₴»: нерозривний пробіл між тисячами, вузький перед «₴» (видимий у жирному Arial).
    const narrow = '<span style="font-size:60%">&nbsp;</span>';
    expect(admin).toContain(`>від 1\u00a0150${narrow}₴</td>`);
    expect(admin).toContain(`>700${narrow}₴</td>`);
    expect(admin).not.toContain('\u202f');
    // Текстова версія — як formatUAH, з U+202F.
    expect(bookingCreatedAdmin(long, ORIGIN).text).toContain('Разом: від 1\u00a0150\u202f₴');
    const customer = bookingCreatedCustomer(long, ORIGIN)?.html ?? '';
    expect(customer).toContain('overflow-wrap:anywhere');
    expect(customer).toContain(
      'href="tel:+380441234567" style="display:inline-block;padding:8px 0',
    );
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
