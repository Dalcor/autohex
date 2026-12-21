import {
  formatDuration,
  formatKyivDateTime,
  formatKyivTime,
  formatServicePrice,
  formatTotal,
  formatUaPhone,
  kyivDateKey,
  weekdayOfDateKey,
  WEEKDAY_SHORT,
} from '@autohex/contracts';
import type { MailMessage } from '../mail/mail-sender';

/** Дані заявки для листів (docs/spec.md, M6). */
export type BookingMail = {
  id: string;
  /** «AH-1042». */
  number: string;
  publicToken: string;
  startsAt: Date;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  carMake: string;
  carModel: string;
  carYear: number | null;
  carPlate: string | null;
  comment: string | null;
  estimatedMin: number;
  services: { name: string; priceUah: number; priceType: 'FIXED' | 'FROM' }[];
  branch: {
    name: string;
    city: string;
    address: string;
    phone: string;
    email: string;
    lat: number;
    lng: number;
  };
};

/** Кольори з дизайн-системи (docs/design.md, «Токени»): у листі CSS-змінних немає, тому значення. */
const C = {
  ink: '#16181B',
  muted: '#555B63',
  paper: '#ECEEEB',
  surface: '#FFFFFF',
  line: '#D3D6D1',
  accent: '#FFC21A',
} as const;
/** Ширина картки листа; Outlook не знає max-width, тому та сама ширина — у MSO-контейнері (D-659). */
const WIDTH = 560;
/** Onest у листі є лише в того, у кого шрифт встановлено; далі — найближчі гротески поштових клієнтів (D-654). */
const FONT = "Onest, 'Helvetica Neue', Arial, sans-serif";

/** «пт 12.01 09:30» — коротка дата для теми листа адміністратору. */
export function formatKyivShort(at: Date): string {
  const key = kyivDateKey(at);
  const [, mm, dd] = key.split('-');
  return `${WEEKDAY_SHORT[weekdayOfDateKey(key)]} ${dd}.${mm} ${formatKyivTime(at)}`;
}

/** «AutoHex Оболонь» → «Оболонь» (у темі листа назва мережі зайва). */
export function branchShortName(name: string): string {
  return name.replace(/^AutoHex\s+/u, '');
}

/** «від 1 150 ₴, близько 1 год 15 хв» — разом у текстовій версії. */
function total(b: BookingMail): string {
  return `${formatTotal(b.services)}, близько ${formatDuration(b.estimatedMin)}`;
}

/** Примітка до суми для клієнта (docs/design.md §7): «від 1 150 ₴» — не повна вартість ремонту. */
export const PRICE_NOTE = 'Ціна роботи, запчастини окремо.';

function car(b: BookingMail): string {
  return [`${b.carMake} ${b.carModel}`, b.carYear, b.carPlate].filter(Boolean).join(', ');
}

export function routeUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── HTML: таблична верстка без зображень і зовнішніх ресурсів (D-654, D-659) ─────

/**
 * Перенос неподільних рядків (довгий email, адреса) у комірці значення, щоб лист на 360 px не розсувався вбік:
 * `overflow-wrap:anywhere` — сучасні клієнти, `word-break:break-word` — WebKit/Gmail, `word-wrap` — старий Outlook (D-661).
 */
const WRAP = 'overflow-wrap:anywhere;word-wrap:break-word;word-break:break-word';

/**
 * Сума в HTML: вузький нерозривний пробіл U+202F перед «₴» (formatUAH, D-653) жирні Helvetica/Arial поштових
 * клієнтів малюють нульової ширини, а `&thinsp;` — ледь помітним. Тому в HTML — нерозривний пробіл зменшеного
 * кегля (60 % ≈ вузький пробіл), що однаково видно в усіх клієнтах; комірка з `nowrap` (D-661).
 * Текстова версія лишається з U+202F.
 */
export const NARROW_SPACE_HTML = '<span style="font-size:60%">&nbsp;</span>';

export function moneyHtml(value: string): string {
  return escapeHtml(value).replace(/\u202f/g, NARROW_SPACE_HTML);
}

type Row = [label: string, value: string];

function rowsHtml(rows: Row[]): string {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">` +
    rows
      .map(
        ([label, value]) =>
          `<tr><td style="padding:8px 16px 8px 0;color:${C.muted};vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td>` +
          `<td style="padding:8px 0;color:${C.ink};vertical-align:top;${WRAP}">${value}</td></tr>`,
      )
      .join('') +
    `</table>`
  );
}

/** Послуги з цінами, «Разом» і примітки під сумою. */
function servicesHtml(b: BookingMail, notes: string[]): string {
  const cell = `border-top:1px solid ${C.line}`;
  const items = b.services
    .map(
      (s) =>
        `<tr><td style="padding:8px 16px 8px 0;${cell};${WRAP}">${escapeHtml(s.name)}</td>` +
        `<td style="padding:8px 0;${cell};text-align:right;white-space:nowrap">${moneyHtml(formatServicePrice(s))}</td></tr>`,
    )
    .join('');
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:24px 0 0">${items}` +
    `<tr><td style="padding:8px 16px 0 0;${cell};font-weight:600">Разом</td>` +
    `<td style="padding:8px 0 0;${cell};text-align:right;font-weight:600;white-space:nowrap">${moneyHtml(formatTotal(b.services))}</td></tr></table>` +
    notes.map((n) => `<p style="margin:8px 0 0;color:${C.muted}">${escapeHtml(n)}</p>`).join('')
  );
}

/**
 * Кнопка-таблиця («bulletproof»): Outlook для Windows не малює padding і радіус у `<a>`, але малює тло комірки.
 * `primary` — жовта заливка; `outline` — рамка 2 px. Висота обох — 56 px (зона дотику ≥ 48).
 */
function button(href: string, label: string, variant: 'primary' | 'outline' = 'primary'): string {
  const td =
    variant === 'primary'
      ? `background:${C.accent};border-radius:8px`
      : `border:2px solid ${C.ink};border-radius:8px`;
  const pad = variant === 'primary' ? '16px 24px' : '14px 22px';
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0 0"><tr><td style="${td}">` +
    `<a href="${escapeHtml(href)}" style="display:inline-block;padding:${pad};color:${C.ink};font-weight:600;` +
    `line-height:24px;text-decoration:none;border-radius:8px">${escapeHtml(label)}</a></td></tr></table>`
  );
}

/**
 * Телефон клієнта в листі філії — головна дія («Зателефонуйте клієнту»): крупне посилання з зоною дотику
 * 20 px шрифт × 30 px рядок + 2×8 px відступу = 46 px (≥ 44, D-661).
 */
function phoneLink(phone: string, label: string): string {
  return (
    `<a href="tel:${escapeHtml(phone)}" style="display:inline-block;padding:8px 0;font-size:20px;line-height:30px;` +
    `font-weight:600;color:${C.ink};text-decoration:underline;white-space:nowrap">${escapeHtml(label)}</a>`
  );
}

/** Текст користувача з переносами рядків (коментар): екранований, переноси — `<br>`. */
function multiline(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, '<br>');
}

function heading(title: string, lead: string): string {
  return (
    `<h1 style="margin:0 0 8px;font-size:24px;line-height:1.25">${escapeHtml(title)}</h1>` +
    `<p style="margin:0 0 16px;color:${C.muted}">${lead}</p>`
  );
}

function layout(title: string, body: string): string {
  return (
    `<!doctype html><html lang="uk"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>` +
    `<body style="margin:0;padding:0;background:${C.paper};font-family:${FONT};font-size:16px;line-height:1.5;color:${C.ink}">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper}"><tr><td align="center" style="padding:24px 16px">` +
    `<!--[if mso]><table role="presentation" width="${WIDTH}" cellpadding="0" cellspacing="0"><tr><td><![endif]-->` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:${WIDTH}px;margin:0 auto;background:${C.surface};border-radius:8px">` +
    `<tr><td style="padding:24px;text-align:left">` +
    `<p style="margin:0 0 16px;font-weight:700;letter-spacing:0.02em">AutoHex</p>${body}</td></tr></table>` +
    `<!--[if mso]></td></tr></table><![endif]-->` +
    `</td></tr></table></body></html>`
  );
}

function servicesText(b: BookingMail): string[] {
  return [
    'Послуги:',
    ...b.services.map((s) => `- ${s.name} — ${formatServicePrice(s)}`),
    `Разом: ${total(b)}`,
  ];
}

// ── Листи ──────────────────────────────────────────────────────────────────────

/**
 * Лист адміністратору філії: тема «Нова заявка AH-1042 · Оболонь · пт 12.01 09:30», тіло — клієнт, телефон,
 * авто, послуги, посилання на заявку в адмінці (docs/spec.md, M6). Кнопка — одразу під даними клієнта,
 * щоб на 360 px була ближче до першого екрана; послуги — нижче (D-659).
 */
export function bookingCreatedAdmin(b: BookingMail, webOrigin: string): MailMessage {
  const when = formatKyivDateTime(b.startsAt);
  const subject = `Нова заявка ${b.number} · ${branchShortName(b.branch.name)} · ${formatKyivShort(b.startsAt)}`;
  const adminUrl = `${webOrigin}/admin/bookings/${encodeURIComponent(b.id)}`;
  const phone = formatUaPhone(b.customerPhone);
  const rows: Row[] = [
    ['Коли', escapeHtml(when)],
    ['Філія', escapeHtml(b.branch.name)],
    ['Клієнт', escapeHtml(b.customerName)],
    ['Телефон', phoneLink(b.customerPhone, phone)],
    ['Авто', escapeHtml(car(b))],
    ...(b.comment ? [['Коментар', multiline(b.comment)] as Row] : []),
    ...(b.customerEmail ? [['Email', escapeHtml(b.customerEmail)] as Row] : []),
  ];

  const text = [
    `Нова заявка ${b.number} на ${when}, ${b.branch.name}.`,
    'Зателефонуйте клієнту, щоб підтвердити запис.',
    '',
    `Клієнт: ${b.customerName}`,
    `Телефон: ${phone}`,
    `Авто: ${car(b)}`,
    ...(b.comment ? [`Коментар: ${b.comment}`] : []),
    ...(b.customerEmail ? [`Email: ${b.customerEmail}`] : []),
    '',
    `Відкрити заявку: ${adminUrl}`,
    '',
    ...servicesText(b),
  ].join('\n');

  const html = layout(
    subject,
    heading(`Нова заявка ${b.number}`, 'Зателефонуйте клієнту, щоб підтвердити запис.') +
      rowsHtml(rows) +
      button(adminUrl, 'Відкрити заявку') +
      servicesHtml(b, [`Робота займе близько ${formatDuration(b.estimatedMin)}.`]),
  );
  return { to: b.branch.email, subject, text, html };
}

/**
 * Лист клієнту, що вказав email: тема «Ви записані в AutoHex на пт, 12 січня, 09:30», адреса, телефон філії,
 * «Маршрут» (docs/spec.md, M6). Філія й час — один раз, у підзаголовку; телефон — один раз, у фразі про перенесення.
 */
export function bookingCreatedCustomer(b: BookingMail, webOrigin: string): MailMessage | null {
  if (!b.customerEmail) return null;
  const when = formatKyivDateTime(b.startsAt);
  const subject = `Ви записані в AutoHex на ${when}`;
  const address = `${b.branch.address}, ${b.branch.city}`;
  const branchPhone = formatUaPhone(b.branch.phone);
  const route = routeUrl(b.branch.lat, b.branch.lng);
  const recordUrl = `${webOrigin}/booking/success?token=${encodeURIComponent(b.publicToken)}`;
  const call = 'Адміністратор зателефонує вам протягом 30 хвилин у робочий час для підтвердження.';
  const changeLead = 'Щоб перенести чи скасувати запис, зателефонуйте у філію:';

  const text = [
    `Ви записані в ${b.branch.name} на ${when}. Номер запису ${b.number}.`,
    '',
    `Адреса: ${address}`,
    `Маршрут: ${route}`,
    `Авто: ${car(b)}`,
    '',
    ...servicesText(b),
    PRICE_NOTE,
    '',
    call,
    `${changeLead} ${branchPhone}.`,
    '',
    `Переглянути запис: ${recordUrl}`,
  ].join('\n');

  const rows: Row[] = [
    ['Номер запису', escapeHtml(b.number)],
    ['Адреса', escapeHtml(address)],
    ['Авто', escapeHtml(car(b))],
  ];
  const html = layout(
    subject,
    heading('Ви записані', `${escapeHtml(b.branch.name)}, ${escapeHtml(when)}.`) +
      rowsHtml(rows) +
      servicesHtml(b, [`Робота займе близько ${formatDuration(b.estimatedMin)}.`, PRICE_NOTE]) +
      `<p style="margin:24px 0 0">${escapeHtml(call)}</p>` +
      `<p style="margin:8px 0 0">${escapeHtml(changeLead)} ${phoneLink(b.branch.phone, branchPhone)}</p>` +
      `<div style="margin:8px 0 0">${button(recordUrl, 'Переглянути запис')}${button(route, 'Маршрут', 'outline')}</div>`,
  );
  return { to: b.customerEmail, subject, text, html };
}
