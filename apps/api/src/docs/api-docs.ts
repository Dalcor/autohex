import type { Express, Request, Response } from 'express';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/** Адреса Swagger UI. Через rewrite сайту — `/api/docs` (D-004). */
export const DOCS_PATH = '/docs';
export const OPENAPI_JSON_PATH = `${DOCS_PATH}/openapi.json`;

/** `API_DOCS=off` вимикає документацію (D-703). Будь-яке інше значення або порожньо — увімкнено. */
export function apiDocsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return (env.API_DOCS ?? '').trim().toLowerCase() !== 'off';
}

/**
 * CSP лише для сторінок `/docs*` (D-704): скрипти й стилі — тільки з цього ж origin, без inline-скриптів.
 * `style-src 'unsafe-inline'` — Swagger UI задає стилі атрибутами; `img-src data:` — його вбудовані іконки.
 */
export const DOCS_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** Файли Swagger UI, які роздаємо. Інших файлів пакета (у т. ч. index.html з демо Petstore) назовні не видно. */
const ASSETS: Record<string, string> = {
  'swagger-ui.css': 'text/css; charset=utf-8',
  'swagger-ui-bundle.js': 'text/javascript; charset=utf-8',
  'favicon-32x32.png': 'image/png',
};

/**
 * Усі посилання відносні (`docs/…` від сторінки `/docs`), тож сторінка однаково працює напряму з API
 * (`/docs`) і через сайт (`/api/docs`), не знаючи префікса проксі (D-702).
 * `?v=<версія swagger-ui-dist>` у посиланнях на статику: її кешують на добу, тож після оновлення пакета браузер
 * одразу бере новий бандл, а не старий разом з новим `init.js` (той — `no-cache`).
 */
function docsHtml(version: string): string {
  const v = `?v=${encodeURIComponent(version)}`;
  return `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>AutoHex API — документація</title>
<link rel="icon" type="image/png" href="docs/favicon-32x32.png${v}">
<link rel="stylesheet" href="docs/swagger-ui.css${v}">
</head>
<body>
<div id="swagger-ui"></div>
<script src="docs/swagger-ui-bundle.js${v}"></script>
<script src="docs/init.js"></script>
</body>
</html>
`;
}

/** Ініціалізація окремим файлом, а не inline: CSP без 'unsafe-inline' для скриптів. */
const INIT_JS = `window.ui = SwaggerUIBundle({
  url: new URL('docs/openapi.json', window.location.href).href,
  dom_id: '#swagger-ui',
  deepLinking: true,
  docExpansion: 'list',
  defaultModelsExpandDepth: 0,
  displayRequestDuration: true,
  tryItOutEnabled: false,
});
`;

function securityHeaders(res: Response): void {
  res.set({
    'content-security-policy': DOCS_CSP,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
  });
}

/** Каталог і версія встановленого `swagger-ui-dist`. */
function swaggerUi(): { dir: string; version: string } {
  const require = createRequire(__filename);
  const pkg = require.resolve('swagger-ui-dist/package.json');
  const { version } = require(pkg) as { version: string };
  return { dir: dirname(pkg), version };
}

/**
 * Swagger UI на `/docs` і специфікація на `/docs/openapi.json` (D-701). Маршрути додаються прямо в express
 * до маршрутів Nest: лише GET і лише ці шляхи, тож ні `/__test__/*`, ні інші маршрути вони не перехоплюють.
 */
export function mountApiDocs(server: Express, document: object): void {
  const { dir, version } = swaggerUi();
  const html = docsHtml(version);
  const json = JSON.stringify(document);

  server.get(DOCS_PATH, (req: Request, res: Response) => {
    securityHeaders(res);
    // `/docs/` → `/docs`: інакше відносні `docs/…` вказували б на `/docs/docs/…`. Відносний Location
    // веде правильно і напряму, і через `/api`.
    if (req.path.endsWith('/')) {
      res.redirect(301, '../docs');
      return;
    }
    res.set('cache-control', 'no-cache').type('html').send(html);
  });

  server.get(OPENAPI_JSON_PATH, (_req: Request, res: Response) => {
    securityHeaders(res);
    res.set('cache-control', 'no-cache').type('json').send(json);
  });

  server.get(`${DOCS_PATH}/init.js`, (_req: Request, res: Response) => {
    securityHeaders(res);
    res.set('cache-control', 'no-cache').type('text/javascript; charset=utf-8').send(INIT_JS);
  });

  for (const [file, type] of Object.entries(ASSETS)) {
    server.get(`${DOCS_PATH}/${file}`, (_req: Request, res: Response) => {
      securityHeaders(res);
      res.set({ 'content-type': type, 'cache-control': 'public, max-age=86400' });
      res.sendFile(join(dir, file));
    });
  }
}
