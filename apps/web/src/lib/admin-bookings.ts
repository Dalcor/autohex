import {
  ADMIN_BOOKINGS_PAGE_SIZE,
  bookingStatuses,
  formatDateKey,
  formatKyivTime,
  isValidDateKey,
  kyivDateKey,
  WEEKDAY_SHORT,
  weekdayOfDateKey,
  type BookingStatus,
} from '@autohex/contracts';

/** Таб статусу: один зі статусів або «Усі». */
export type StatusTab = BookingStatus | 'all';

/** Фільтри списку заявок — те, що лежить в адресі сторінки (D-502). */
export type BookingFilters = {
  status: StatusTab;
  branch: string | null;
  from: string | null;
  to: string | null;
  q: string;
  page: number;
};

/** За замовчуванням — нові заявки, найновіші вгорі (docs/spec.md, M5 «UI»). */
export const DEFAULT_STATUS: StatusTab = 'NEW';

const isStatus = (v: string): v is BookingStatus =>
  (bookingStatuses as readonly string[]).includes(v);

/** Адреса → фільтри. Невідомі й зламані значення тихо замінюються типовими. */
export function parseFilters(params: URLSearchParams): BookingFilters {
  const status = params.get('status') ?? '';
  const page = Number(params.get('page'));
  const date = (key: string) => {
    const v = params.get(key);
    return v && isValidDateKey(v) ? v : null;
  };
  return {
    status: status === 'all' ? 'all' : isStatus(status) ? status : DEFAULT_STATUS,
    branch: params.get('branch')?.trim() || null,
    from: date('from'),
    to: date('to'),
    q: params.get('q')?.trim() ?? '',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** Фільтри → адреса сторінки: лише те, що відрізняється від типового. */
export function filtersSearch(f: BookingFilters): string {
  const p = new URLSearchParams();
  if (f.status !== DEFAULT_STATUS) p.set('status', f.status);
  if (f.branch) p.set('branch', f.branch);
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.q) p.set('q', f.q);
  if (f.page > 1) p.set('page', String(f.page));
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Посилання на список з іншими фільтрами (зміна будь-чого, крім сторінки, повертає на першу). */
export function bookingsHref(f: BookingFilters, patch: Partial<BookingFilters> = {}): string {
  const next = { ...f, page: 1, ...patch };
  return `/admin/bookings${filtersSearch(next)}`;
}

/** Фільтри → квері GET /api/admin/bookings. */
export function apiQuery(f: BookingFilters): string {
  const p = new URLSearchParams();
  if (f.status !== 'all') p.set('status', f.status);
  if (f.branch) p.set('branch', f.branch);
  if (f.from) p.set('dateFrom', f.from);
  if (f.to) p.set('dateTo', f.to);
  if (f.q) p.set('q', f.q);
  p.set('page', String(f.page));
  p.set('pageSize', String(ADMIN_BOOKINGS_PAGE_SIZE));
  p.set('sort', '-createdAt');
  return `?${p.toString()}`;
}

/** Чи задано щось, крім табу статусу (тоді порожній список — «За цими фільтрами…»). */
export function hasNarrowingFilters(f: BookingFilters): boolean {
  return Boolean(f.branch || f.from || f.to || f.q);
}

/** Скинуті фільтри: таб «Нові», усі філії, без періоду й пошуку. */
export const RESET_FILTERS: BookingFilters = {
  status: DEFAULT_STATUS,
  branch: null,
  from: null,
  to: null,
  q: '',
  page: 1,
};

/** Порожній таб без інших фільтрів: «Нових заявок немає.» */
export const emptyTabMessages: Record<BookingStatus, string> = {
  NEW: 'Нових заявок немає.',
  CONFIRMED: 'Підтверджених заявок немає.',
  IN_PROGRESS: 'Заявок у роботі немає.',
  DONE: 'Виконаних заявок немає.',
  CANCELLED: 'Скасованих заявок немає.',
};

/** Коротко для списку: «чт 14.01 10:00» (час Києва). */
export function formatVisitShort(iso: string): string {
  const at = new Date(iso);
  const key = kyivDateKey(at);
  const [, m, d] = key.split('-');
  return `${WEEKDAY_SHORT[weekdayOfDateKey(key)]} ${d}.${m} ${formatKyivTime(at)}`;
}

/**
 * Дата й час у картці заявки й історії — той самий формат, що й візит: «ср, 13 січня, 09:12»;
 * рік — лише коли він не поточний: «пн, 21 грудня 2026, 23:47».
 */
export function formatDateTime(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const key = kyivDateKey(at);
  const [y] = key.split('-');
  const date = formatDateKey(key);
  const year = y === kyivDateKey(now).slice(0, 4) ? '' : ` ${y}`;
  return `${date}${year}, ${formatKyivTime(at)}`;
}

/**
 * Куди веде «Усі заявки» з картки: список з тими самими фільтрами й сторінкою, з якими її відкрили (`?list=`).
 * Значення перевіряється як звичайна адреса списку — сторонні параметри відкидаються.
 */
export function listHref(list: string | null | undefined): string {
  if (!list) return '/admin/bookings';
  const f = parseFilters(new URLSearchParams(list));
  return `/admin/bookings${filtersSearch(f)}`;
}

/** Посилання на картку заявки, що пам’ятає фільтри списку. */
export function bookingHref(id: string, f: BookingFilters): string {
  const list = filtersSearch(f);
  return `/admin/bookings/${encodeURIComponent(id)}${list ? `?list=${encodeURIComponent(list.slice(1))}` : ''}`;
}

/** Заголовок вкладки: «(3) AutoHex Адмінка», коли є нові заявки (docs/spec.md, M5 «UI»). */
export function bookingsTabTitle(newCount: number): string {
  return newCount > 0 ? `(${newCount}) AutoHex Адмінка` : 'Заявки · AutoHex Адмінка';
}

/**
 * «Заміна оливи +1» → назва першої послуги і «+1» окремо: у вузькій колонці обрізається лише назва,
 * а кількість інших послуг видно завжди (design M5, коло 2).
 */
export function splitServicesSummary(summary: string): { first: string; more: string | null } {
  const m = /^(.*\S)\s+(\+\d+)$/.exec(summary);
  return m ? { first: m[1] ?? summary, more: m[2] ?? null } : { first: summary, more: null };
}
