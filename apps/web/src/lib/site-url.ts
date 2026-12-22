/**
 * Адреса сайту для абсолютних URL у метаданих (og:image, twitter:image) — metadataBase у app/layout.tsx (D-722).
 * Пріоритет: явний WEB_PORT з команди (локально і в e2e) → NEXT_PUBLIC_SITE_URL (власний домен поза Vercel або
 * навмисне перевизначення) → VERCEL_PROJECT_PRODUCTION_URL (Vercel задає сам: production-домен, також у preview)
 * → http://localhost:3000.
 * На production-деплої Vercel (VERCEL_ENV=production) без жодної адреси — помилка, а не тихий localhost: інакше всі
 * og:image вели б на localhost (як D-609 для API_URL). next.config.ts викликає функцію, тож падає сама збірка.
 * Без імпортів з alias `@/`, як api-url.ts.
 */
export function resolveSiteUrl(env: Record<string, string | undefined> = process.env): URL {
  if (env.WEB_PORT) return new URL(`http://localhost:${env.WEB_PORT}`);
  const explicit = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return new URL(explicit.replace(/\/+$/, ''));
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return new URL(`https://${vercel.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`);
  if (env.VERCEL_ENV === 'production') {
    throw new Error(
      'Не вдалося визначити адресу сайту для прев’ю посилань: немає ні NEXT_PUBLIC_SITE_URL, ні VERCEL_PROJECT_PRODUCTION_URL. ' +
        'У Vercel → Settings → Environment Variables увімкніть «Automatically expose System Environment Variables» ' +
        'або задайте NEXT_PUBLIC_SITE_URL (напр. https://autohex.com.ua) і перезапустіть деплой. Див. docs/setup.md, «Деплой».',
    );
  }
  return new URL('http://localhost:3000');
}
