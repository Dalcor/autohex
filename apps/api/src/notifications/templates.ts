import {
  formatDuration,
  formatKyivDateTime,
  formatKyivTime,
  formatUAH,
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

function servicePrice(s: BookingMail['services'][number]): string {
  return s.priceUah === 0 ? 'безкоштовно' : formatUAH(s.priceUah, { from: s.priceType === 'FROM' });
}

function totalPrice(b: BookingMail): string {
  const sum = b.services.reduce((acc, s) => acc + s.priceUah, 0);
  if (sum === 0) return 'безкоштовно';
  return formatUAH(sum, { from: b.services.some((s) => s.priceType === 'FROM') });
}

function total(b: BookingMail): string {
  return `${totalPrice(b)}, близько ${formatDuration(b.estimatedMin)}`;
}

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

// ── HTML: проста таблична верстка без зовнішніх зображень і шрифтів ─────────────

type Row = [label: string, value: string];

function rowsHtml(rows: Row[]): string {
  return rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 16px 8px 0;color:${C.muted};vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td>` +
        `<td style="padding:8px 0;color:${C.ink};vertical-align:top">${value}</td></tr>`,
    )
    .join('');
}

function servicesHtml(b: BookingMail): string {
  const items = b.services
    .map(
      (s) =>
        `<tr><td style="padding:8px 16px 8px 0;border-top:1px solid ${C.line}">${escapeHtml(s.name)}</td>` +
        `<td style="padding:8px 0;border-top:1px solid ${C.line};text-align:right;white-space:nowrap">${escapeHtml(servicePrice(s))}</td></tr>`,
    )
    .join('');
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:16px 0 0">${items}` +
    `<tr><td style="padding:8px 16px 0 0;border-top:1px solid ${C.line};font-weight:600">Разом</td>` +
    `<td style="padding:8px 0 0;border-top:1px solid ${C.line};text-align:right;font-weight:600;white-space:nowrap">${escapeHtml(totalPrice(b))}</td></tr></table>` +
    `<p style="margin:8px 0 0;color:${C.muted}">Робота займе близько ${escapeHtml(formatDuration(b.estimatedMin))}.</p>`
  );
}

function button(href: string, label: string): string {
  return (
    `<a href="${escapeHtml(href)}" style="display:inline-block;background:${C.accent};color:${C.ink};` +
    `font-weight:600;text-decoration:none;padding:16px 24px;border-radius:8px;margin:24px 0 0">${escapeHtml(label)}</a>`
  );
}

function link(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="color:${C.ink};text-decoration:underline;white-space:nowrap">${escapeHtml(label)}</a>`;
}

/** Номер телефону не розривається між рядками. */
function nowrap(text: string): string {
  return `<span style="white-space:nowrap">${escapeHtml(text)}</span>`;
}

function layout(title: string, body: string): string {
  return (
    `<!doctype html><html lang="uk"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>` +
    `<body style="margin:0;padding:0;background:${C.paper};font-family:${FONT};font-size:16px;line-height:1.5;color:${C.ink}">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper}"><tr><td style="padding:24px 16px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:${C.surface};border-top:8px solid ${C.accent};border-radius:8px">` +
    `<tr><td style="padding:24px">` +
    `<p style="margin:0 0 16px;font-weight:700;letter-spacing:0.02em">AutoHex</p>${body}</td></tr></table>` +
    `</td></tr></table></body></html>`
  );
}

// ── Листи ──────────────────────────────────────────────────────────────────────

/**
 * Лист адміністратору філії: тема «Нова заявка AH-1042 · Оболонь · пт 12.01 09:30», тіло — клієнт, телефон,
 * авто, послуги, посилання на заявку в адмінці (docs/spec.md, M6).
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
    ['Телефон', link(`tel:${b.customerPhone}`, phone)],
    ...(b.customerEmail ? [['Email', escapeHtml(b.customerEmail)] as Row] : []),
    ['Авто', escapeHtml(car(b))],
    ...(b.comment ? [['Коментар', escapeHtml(b.comment)] as Row] : []),
  ];

  const text = [
    `Нова заявка ${b.number} на ${when}, ${b.branch.name}.`,
    '',
    `Клієнт: ${b.customerName}`,
    `Телефон: ${phone}`,
    ...(b.customerEmail ? [`Email: ${b.customerEmail}`] : []),
    `Авто: ${car(b)}`,
    ...(b.comment ? [`Коментар: ${b.comment}`] : []),
    '',
    'Послуги:',
    ...b.services.map((s) => `- ${s.name} — ${servicePrice(s)}`),
    `Разом: ${total(b)}`,
    '',
    'Зателефонуйте клієнту, щоб підтвердити запис.',
    `Заявка в адмінці: ${adminUrl}`,
  ].join('\n');

  const html = layout(
    subject,
    `<h1 style="margin:0 0 8px;font-size:24px;line-height:1.25">Нова заявка ${escapeHtml(b.number)}</h1>` +
      `<p style="margin:0 0 16px;color:${C.muted}">Зателефонуйте клієнту, щоб підтвердити запис.</p>` +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rowsHtml(rows)}</table>` +
      servicesHtml(b) +
      button(adminUrl, 'Відкрити заявку'),
  );
  return { to: b.branch.email, subject, text, html };
}

/**
 * Лист клієнту, що вказав email: тема «Ви записані в AutoHex на пт, 12 січня, 09:30», адреса, телефон філії,
 * посилання «Маршрут» (docs/spec.md, M6).
 */
export function bookingCreatedCustomer(b: BookingMail, webOrigin: string): MailMessage | null {
  if (!b.customerEmail) return null;
  const when = formatKyivDateTime(b.startsAt);
  const subject = `Ви записані в AutoHex на ${when}`;
  const address = `${b.branch.address}, ${b.branch.city}`;
  const branchPhone = formatUaPhone(b.branch.phone);
  const route = routeUrl(b.branch.lat, b.branch.lng);
  const detailsUrl = `${webOrigin}/booking/success?token=${encodeURIComponent(b.publicToken)}`;
  const call = 'Адміністратор зателефонує вам протягом 30 хвилин у робочий час для підтвердження.';
  const changeLead = 'Щоб перенести чи скасувати запис, зателефонуйте у філію:';
  const change = `${changeLead} ${branchPhone}.`;

  const text = [
    `Ви записані в ${b.branch.name}. Номер запису ${b.number}.`,
    '',
    `Коли: ${when}`,
    `Адреса: ${address}`,
    `Маршрут: ${route}`,
    `Телефон філії: ${branchPhone}`,
    `Авто: ${car(b)}`,
    '',
    'Послуги:',
    ...b.services.map((s) => `- ${s.name} — ${servicePrice(s)}`),
    `Разом: ${total(b)}`,
    '',
    call,
    change,
    '',
    `Деталі запису: ${detailsUrl}`,
  ].join('\n');

  const rows: Row[] = [
    ['Номер запису', escapeHtml(b.number)],
    ['Коли', escapeHtml(when)],
    ['Адреса', `${escapeHtml(address)}<br>${link(route, 'Маршрут')}`],
    ['Телефон філії', link(`tel:${b.branch.phone}`, branchPhone)],
    ['Авто', escapeHtml(car(b))],
  ];
  const html = layout(
    subject,
    `<h1 style="margin:0 0 8px;font-size:24px;line-height:1.25">Ви записані</h1>` +
      `<p style="margin:0 0 16px;color:${C.muted}">${escapeHtml(b.branch.name)}, ${escapeHtml(when)}.</p>` +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rowsHtml(rows)}</table>` +
      servicesHtml(b) +
      `<p style="margin:24px 0 0">${escapeHtml(call)}</p>` +
      `<p style="margin:8px 0 0;color:${C.muted}">${escapeHtml(changeLead)} ${nowrap(branchPhone)}.</p>` +
      button(detailsUrl, 'Деталі запису'),
  );
  return { to: b.customerEmail, subject, text, html };
}
