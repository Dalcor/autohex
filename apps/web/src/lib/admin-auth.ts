/**
 * Маршрути входу в адмінку. Без імпортів з alias `@/` і без React: файл читає proxy.ts (edge) і e2e.
 */
export const ADMIN_LOGIN_PATH = '/admin/login';
/** Куди вести після входу, якщо `?next=` немає (AC-M4-01). */
export const ADMIN_HOME_PATH = '/admin/bookings';

/**
 * Безпечна адреса повернення після входу: лише сторінки адмінки цього сайту.
 * Інше (`https://…`, `//evil`, `/\evil`, сама сторінка входу) — на `/admin/bookings`, щоб `?next=` не вивів на чужий сайт.
 */
export function safeAdminNext(next: string | string[] | null | undefined): string {
  const value = Array.isArray(next) ? next[0] : next;
  if (!value || /[\\\s]/.test(value) || value.startsWith('//')) return ADMIN_HOME_PATH;
  let url: URL;
  try {
    url = new URL(value, 'http://autohex.invalid');
  } catch {
    return ADMIN_HOME_PATH;
  }
  if (url.origin !== 'http://autohex.invalid') return ADMIN_HOME_PATH;
  const isAdmin = url.pathname === '/admin' || url.pathname.startsWith('/admin/');
  if (!isAdmin || url.pathname.startsWith(ADMIN_LOGIN_PATH)) return ADMIN_HOME_PATH;
  return `${url.pathname}${url.search}`;
}

/** `/admin/login?next=%2Fadmin%2Fbookings` (AC-M4-03). */
export function adminLoginUrl(from: string): string {
  const next = safeAdminNext(from);
  return `${ADMIN_LOGIN_PATH}?${new URLSearchParams({ next }).toString()}`;
}
