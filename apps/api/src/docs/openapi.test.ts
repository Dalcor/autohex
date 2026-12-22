import {
  apiErrorSchema,
  createBookingSchema,
  loginSchema,
  SESSION_COOKIE,
} from '@autohex/contracts';
import type { INestApplication } from '@nestjs/common';
import { Validator } from '@seriousme/openapi-schema-validator';
import type { Express } from 'express';
import { createRequire } from 'node:module';
import request from 'supertest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { makeApp } from '../../test/make-app';
import { apiDocsEnabled, DOCS_CSP } from './api-docs';
import {
  buildOpenApiDocument,
  createBookingExample,
  loginExample,
  zodToJsonSchema,
} from './openapi';

type Doc = {
  openapi: string;
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema>; securitySchemes: Record<string, unknown> };
};
type Operation = {
  security?: unknown[];
  requestBody?: { content: { 'application/json': { schema: { $ref: string } } } };
  responses: Record<string, unknown>;
};
type Schema = { type?: string; required?: string[]; properties?: Record<string, Schema> };

const doc = buildOpenApiDocument() as unknown as Doc;

/** Prisma без БД: /health відповідає `db: up`, решта маршрутів у цих тестах до БД не ходить. */
const fakePrisma = () => ({
  $queryRaw: vi.fn().mockResolvedValue([{ ok: 1 }]),
  $disconnect: vi.fn(),
});

type RouteLayer = { name: string; method?: string };
type RouterLayer = { route?: { path: string; stack: RouteLayer[] } };

/**
 * Маршрути контролерів Nest після init: «GET /branches/{slug}». Беремо лише обробники, які Nest називає
 * `<Контролер>.<метод>`; шари middleware на шлях (AdminAuthMiddleware на `/admin/*` Nest вішає на кожен
 * HTTP-метод з обробником `handler`) і анонімні GET документації — не маршрути API. Тож новий `@Get()` на
 * `@Controller('admin')` чи `@All()` потрапить у список, навіть якщо його шлях збігається з middleware.
 */
function routesOf(app: INestApplication): string[] {
  const server = app.getHttpAdapter().getInstance() as Express & {
    router: { stack: RouterLayer[] };
  };
  const routes = new Set<string>();
  for (const { route } of server.router.stack) {
    if (!route) continue;
    const path = route.path.replace(/:(\w+)/g, '{$1}');
    for (const layer of route.stack) {
      if (!/^\w+Controller\.\w+$/.test(layer.name) || !layer.method) continue;
      routes.add(`${layer.method.toUpperCase()} ${path}`);
    }
  }
  return [...routes];
}

describe('OpenAPI-документ', () => {
  it('валідний OpenAPI 3.1 за офіційною схемою', async () => {
    const result = await new Validator().validate(structuredClone(doc));
    expect(result.errors ?? []).toEqual([]);
    expect(result.valid).toBe(true);
    expect(doc.openapi).toBe('3.1.0');
  });

  it('містить усі ключові шляхи й не містить службових /__test__', () => {
    expect(Object.keys(doc.paths).sort()).toEqual(
      [
        '/health',
        '/services',
        '/branches',
        '/branches/{slug}',
        '/branches/{slug}/slots',
        '/bookings',
        '/bookings/public/{token}',
        '/bookings/public/{token}/calendar.ics',
        '/auth/login',
        '/auth/logout',
        '/auth/me',
        '/admin/bookings',
        '/admin/bookings/{id}',
        '/admin/bookings/{id}/status',
      ].sort(),
    );
    expect(JSON.stringify(doc)).not.toContain('__test__');
  });

  it('тіло POST /bookings — це createBookingSchema з контрактів: ті самі обов’язкові поля', () => {
    const op = doc.paths['/bookings']?.post;
    expect(op?.requestBody?.content['application/json'].schema.$ref).toBe(
      '#/components/schemas/CreateBookingRequest',
    );
    const schema = doc.components.schemas.CreateBookingRequest;
    expect(schema).toEqual(zodToJsonSchema(createBookingSchema, 'input'));
    expect([...(schema?.required ?? [])].sort()).toEqual(
      ['branchSlug', 'car', 'consent', 'customer', 'serviceSlugs', 'startsAt'].sort(),
    );
    expect([...(schema?.properties?.customer?.required ?? [])].sort()).toEqual(['name', 'phone']);
    expect([...(schema?.properties?.car?.required ?? [])].sort()).toEqual(['make', 'model']);
    // Межа безпечного цілого і регулярка ISO 8601 прибрані — лишаються правила бізнесу.
    expect(JSON.stringify(schema)).not.toContain(String(Number.MAX_SAFE_INTEGER));
    expect(schema?.properties?.startsAt).toEqual({ type: 'string', format: 'date-time' });
  });

  it('приклади тіл проходять ті самі Zod-схеми, що й API', () => {
    expect(createBookingSchema.safeParse(createBookingExample).success).toBe(true);
    expect(loginSchema.safeParse(loginExample).success).toBe(true);
  });

  it('помилки — схема ApiError; адмінські операції захищені cookie-сесією', () => {
    expect(doc.components.securitySchemes.adminSession).toMatchObject({
      type: 'apiKey',
      in: 'cookie',
      name: SESSION_COOKIE,
    });
    for (const [path, ops] of Object.entries(doc.paths)) {
      for (const op of Object.values(ops)) {
        for (const [status, response] of Object.entries(op.responses)) {
          if (Number(status) < 400) continue;
          expect(JSON.stringify(response), `${path} ${status}`).toContain(
            '#/components/schemas/ApiError',
          );
        }
        if (path.startsWith('/admin/')) {
          expect(op.security, path).toEqual([{ adminSession: [] }]);
          expect(Object.keys(op.responses)).toEqual(expect.arrayContaining(['401', '403']));
        }
      }
    }
    expect(Object.keys(doc.paths['/bookings']?.post?.responses ?? {}).sort()).toEqual(
      ['201', '400', '403', '404', '409', '429'].sort(),
    );
    expect(Object.keys(doc.paths['/auth/login']?.post?.responses ?? {}).sort()).toEqual(
      ['200', '400', '401', '403', '429'].sort(),
    );
  });
});

describe('Коди помилок у документі', () => {
  const STATUS: Record<string, string> = {
    VALIDATION_ERROR: '400',
    UNAUTHORIZED: '401',
    FORBIDDEN: '403',
    NOT_FOUND: '404',
    CONFLICT: '409',
    RATE_LIMITED: '429',
  };
  type ErrorResponse = { content: { 'application/json': { example: unknown } } };

  it('лише 400/401/403/404/409/429, приклад — валідний ApiError з кодом свого статусу', () => {
    for (const [path, ops] of Object.entries(doc.paths)) {
      for (const [method, op] of Object.entries(ops)) {
        for (const [status, response] of Object.entries(op.responses)) {
          if (Number(status) < 400) continue;
          const where = `${method.toUpperCase()} ${path} ${status}`;
          expect(['400', '401', '403', '404', '409', '429'], where).toContain(status);
          const example = apiErrorSchema.parse(
            (response as ErrorResponse).content['application/json'].example,
          );
          expect(STATUS[example.code], where).toBe(status);
        }
      }
    }
  });

  it('задокументовані 400 справді приходять від API у форматі ApiError', async () => {
    const app = await makeApp({ testSupport: false, prisma: fakePrisma() });
    try {
      const server = app.getHttpServer();
      const badJson = await request(server)
        .post('/auth/logout')
        .set('content-type', 'application/json')
        .send('{')
        .expect(400);
      expect(apiErrorSchema.parse(badJson.body).code).toBe('VALIDATION_ERROR');
      expect(doc.paths['/auth/logout']?.post?.responses).toHaveProperty('400');

      const invalid = await request(server).post('/bookings').send({}).expect(400);
      const body = apiErrorSchema.parse(invalid.body);
      expect(Object.keys(body.fields ?? {})).toEqual(
        expect.arrayContaining(['branchSlug', 'consent']),
      );
    } finally {
      await app.close();
    }
  });
});

describe('Swagger UI на /docs', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    vi.unstubAllEnvs();
    await app?.close();
    app = undefined;
  });

  describe('з усіма маршрутами (NODE_ENV=test)', () => {
    let routes: string[];

    beforeAll(async () => {
      const a = await makeApp({ testSupport: true, prisma: fakePrisma() });
      routes = routesOf(a);
      await a.close();
    });

    it('документовано рівно ті маршрути Nest, що є в API (крім /__test__ і самих /docs)', () => {
      const api = routes.filter(
        (r) => !r.includes(' /__test__') && !r.includes(' /docs') && !r.startsWith('HEAD '),
      );
      const documented = Object.entries(doc.paths).flatMap(([path, ops]) =>
        Object.keys(ops).map((m) => `${m.toUpperCase()} ${path}`),
      );
      expect(api.sort()).toEqual(documented.sort());
      // Перевірка має сенс, лише якщо службові маршрути справді були зареєстровані.
      expect(routes).toContain('GET /__test__/mail');
    });
  });

  it('віддає сторінку, JSON і статику з CSP лише для /docs', async () => {
    app = await makeApp({ testSupport: true, prisma: fakePrisma() });
    const server = app.getHttpServer();

    const page = await request(server).get('/docs').expect(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.headers['content-security-policy']).toBe(DOCS_CSP);
    // Версія пакета в адресі статики: оновлення swagger-ui-dist скидає добовий кеш (D-711).
    const { version } = createRequire(__filename)('swagger-ui-dist/package.json') as {
      version: string;
    };
    expect(page.text).toContain(`docs/swagger-ui-bundle.js?v=${version}`);
    expect(page.text).toContain(`docs/swagger-ui.css?v=${version}`);
    expect(page.text).not.toMatch(/<script>(?!<)/);

    const json = await request(server).get('/docs/openapi.json').expect(200);
    expect(json.headers['content-type']).toContain('application/json');
    expect(json.body).toEqual(JSON.parse(JSON.stringify(doc)));

    await request(server)
      .get('/docs/init.js')
      .expect(200)
      .expect('content-type', /javascript/);
    await request(server).get('/docs/swagger-ui-bundle.js').expect(200);
    await request(server).get('/docs/swagger-ui.css').expect(200).expect('content-type', /css/);
    // Демо-сторінка пакета (Petstore) й інші файли назовні не видно.
    const hidden = await request(server).get('/docs/index.html').expect(404);
    expect(hidden.body.code).toBe('NOT_FOUND');

    // «/docs/» → «/docs» відносним шляхом: працює і напряму, і через /api на сайті.
    await request(server).get('/docs/').expect(301).expect('location', '../docs');

    // Інші маршрути без CSP документації і працюють як раніше.
    const health = await request(server).get('/health').expect(200);
    expect(health.body).toEqual({ status: 'ok', db: 'up' });
    expect(health.headers['content-security-policy']).toBeUndefined();
  });

  it('/docs не перехоплює /__test__/* і не ламає наявні маршрути', async () => {
    app = await makeApp({ testSupport: true, prisma: fakePrisma() });
    const server = app.getHttpServer();
    const mail = await request(server).get('/__test__/mail').expect(200);
    expect(mail.body).toEqual({ items: [] });
    expect(mail.headers['content-security-policy']).toBeUndefined();
    const notFound = await request(server).get('/nope').expect(404);
    expect(notFound.body.code).toBe('NOT_FOUND');
    // Змінювальних запитів на /docs немає — POST іде далі в Nest і отримує звичайну 404.
    await request(server).post('/docs').send({}).expect(404);
  });

  it('API_DOCS=off вимикає документацію: /docs — 404, решта API працює', async () => {
    vi.stubEnv('API_DOCS', 'off');
    app = await makeApp({ testSupport: false, prisma: fakePrisma() });
    const server = app.getHttpServer();
    const res = await request(server).get('/docs').expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
    await request(server).get('/docs/openapi.json').expect(404);
    await request(server).get('/health').expect(200);
  });

  it('apiDocsEnabled: вимикає лише явне «off»', () => {
    expect(apiDocsEnabled({})).toBe(true);
    expect(apiDocsEnabled({ API_DOCS: 'on' })).toBe(true);
    expect(apiDocsEnabled({ API_DOCS: ' OFF ' })).toBe(false);
  });
});
