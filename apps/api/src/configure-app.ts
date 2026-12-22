import { TEST_NOW_HEADER } from '@autohex/contracts';
import type { INestApplication } from '@nestjs/common';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { AppOptions } from './app.module';
import { testNowStorage } from './clock/clock';
import { ApiException } from './common/api-exception';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { ConfigError } from './common/config-error';
import { sameOriginOnly } from './common/same-origin';
import { toApiError } from './common/to-api-error';
import { apiDocsEnabled, mountApiDocs } from './docs/api-docs';
import { buildOpenApiDocument } from './docs/openapi';

export const MISSING_WEB_ORIGIN =
  'WEB_ORIGIN не задано: у production потрібна адреса сайту, напр. https://autohex.vercel.app (docs/setup.md, D-658)';

/**
 * Origin сайту для CORS, перевірки Origin і посилань у листах. Явний WEB_PORT з команди перемагає WEB_ORIGIN
 * з apps/api/.env — той самий пріоритет, що й для портів API (D-041); WEB_ORIGIN — для production.
 * Кінцевий «/» відкидається; у production без WEB_ORIGIN API не стартує (D-658).
 */
export function resolveWebOrigin(env: Record<string, string | undefined> = process.env): string {
  if (env.WEB_PORT) return `http://localhost:${env.WEB_PORT}`;
  const origin = (env.WEB_ORIGIN ?? '').trim().replace(/\/+$/, '');
  if (origin) return origin;
  if (env.NODE_ENV === 'production') throw new ConfigError(MISSING_WEB_ORIGIN);
  return 'http://localhost:3000';
}

/**
 * Спільне налаштування застосунку для main.ts і для тестів (supertest),
 * щоб тести перевіряли ту саму поведінку, що й production.
 * Застосунок має бути створений з `{ bodyParser: false }`.
 */
export function configureApp(app: INestApplication, options: AppOptions): void {
  const server = app.getHttpAdapter().getInstance() as express.Express;

  // Кількість проксі перед API (Render, Vercel), щоб req.ip був IP клієнта для rate limit (D-035).
  const hops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  if (hops > 0) server.set('trust proxy', hops);

  // Swagger UI і OpenAPI на /docs (D-701); API_DOCS=off вимикає (D-703).
  if (apiDocsEnabled()) mountApiDocs(server, buildOpenApiDocument());

  const webOrigin = resolveWebOrigin();
  // Змінювальні запити з чужого сайту (CSRF) — 403 ще до розбору тіла (D-403).
  app.use(sameOriginOnly(webOrigin));

  // Власний JSON-парсер: зламаний JSON → ApiError VALIDATION_ERROR, а не HTML-сторінка express.
  const parseJson = express.json({ limit: '100kb' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    parseJson(req, res, (err?: unknown) => {
      if (!err) return next();
      const { status, body } = toApiError(err);
      res.status(status).json(body);
    });
  });

  if (options.testSupport) {
    // x-test-now: «зараз» для цього запиту (docs/user-flows.md). Лише NODE_ENV=test.
    app.use((req: Request, res: Response, next: NextFunction) => {
      const raw = req.header(TEST_NOW_HEADER);
      if (!raw) return next();
      const at = new Date(raw);
      if (Number.isNaN(at.getTime())) {
        const { status, body } = toApiError(
          ApiException.validation({ [TEST_NOW_HEADER]: 'Очікується дата у форматі ISO 8601.' }),
        );
        res.status(status).json(body);
        return;
      }
      testNowStorage.run(at, next);
    });
  }

  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableCors({ origin: webOrigin, credentials: true });
  app.enableShutdownHooks();
}
