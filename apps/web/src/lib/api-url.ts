/**
 * Адреса API для сервера Next (rewrite /api/* і serverApiFetch) та e2e.
 * Пріоритет: явний API_PORT з команди → API_URL (Vercel/production) → localhost:4000.
 * API_PORT перемагає, щоб API_URL з .env.local не відправив worktree модуля в чужий API (D-030).
 * Без імпортів з alias `@/`: файл читають next.config.ts і Playwright.
 */
export function resolveApiUrl(env: Record<string, string | undefined> = process.env): string {
  if (env.API_PORT) return `http://localhost:${env.API_PORT}`;
  return (env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
}
