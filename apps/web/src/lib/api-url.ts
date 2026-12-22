/**
 * Адреса API для сервера Next (rewrite /api/* і serverApiFetch) та e2e.
 * Пріоритет: явний API_PORT з команди → API_URL (Vercel/production) → localhost:4000.
 * API_PORT перемагає, щоб API_URL з .env.local не відправив worktree модуля в чужий API (D-030).
 * На production-деплої Vercel (VERCEL_ENV=production) без API_URL — помилка, а не тихий localhost:
 * rewrite вшивається у збірку, і сайт без неї лишився б без даних (D-609).
 * Без імпортів з alias `@/`: файл читають next.config.ts і Playwright.
 */
export function resolveApiUrl(env: Record<string, string | undefined> = process.env): string {
  if (env.API_PORT) return `http://localhost:${env.API_PORT}`;
  if (env.API_URL) return env.API_URL.replace(/\/+$/, '');
  if (env.VERCEL_ENV === 'production') {
    throw new Error(
      'Не задано API_URL: у Vercel → Settings → Environment Variables додайте адресу API на Render ' +
        '(напр. https://autohex-api.onrender.com) і перезапустіть деплой. Див. docs/setup.md, «Деплой».',
    );
  }
  return 'http://localhost:4000';
}
