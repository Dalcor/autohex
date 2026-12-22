import {
  adminBookingListSchema,
  adminBookingMessages,
  adminBookingSchema,
  adminBookingsQuerySchema,
  apiErrorSchema,
  apiMessages,
  authMessages,
  authResponseSchema,
  bookingMessages,
  branchMessages,
  branchSchema,
  changeBookingStatusSchema,
  createBookingResponseSchema,
  createBookingSchema,
  duplicateBookingMessage,
  finalStatusMessage,
  healthResponseSchema,
  IDEMPOTENCY_KEY_HEADER,
  IDEMPOTENCY_KEY_PATTERN,
  loginSchema,
  publicBookingSchema,
  SESSION_COOKIE,
  SESSION_TTL_DAYS,
  servicesResponseSchema,
  slotsQuerySchema,
  slotsResponseSchema,
  slotTakenMessage,
  updateAdminBookingSchema,
  type ApiError,
  type ApiErrorCode,
  type CreateBookingInput,
  type LoginInput,
} from '@autohex/contracts';
import { z } from 'zod';
import { SESSION_TTL_MS } from '../auth/session-cookie';
import { zodIssuesToFields } from '../common/zod-validation.pipe';

/**
 * Специфікація OpenAPI 3.1 для API AutoHex (D-700). Схеми тіл і відповідей — не вручну, а з Zod-схем
 * `@autohex/contracts` через вбудований `z.toJSONSchema` (Zod 4): контракт міняється в одному місці,
 * документація — разом з ним. Тут лише те, чого в Zod немає: шляхи, коди відповідей, описи, приклади.
 * Службові `/__test__/*` не документуються: у production їх немає.
 */

type JsonSchema = Record<string, unknown>;
type Io = 'input' | 'output';

const MAX_SAFE = Number.MAX_SAFE_INTEGER;

/** Прибирає з JSON Schema шум, який Zod додає для точності, але який заважає читати документацію. */
function tidy(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(tidy);
  if (!node || typeof node !== 'object') return node;
  const out: JsonSchema = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === '$schema') continue;
    out[key] = tidy(value);
  }
  // Межі безпечного цілого з z.number().int() — не правило бізнесу.
  if (out.maximum === MAX_SAFE) delete out.maximum;
  if (out.minimum === -MAX_SAFE) delete out.minimum;
  // Регулярний вираз ISO 8601 на пів екрана: `format: date-time` каже те саме.
  if (out.format === 'date-time') delete out.pattern;
  return out;
}

/**
 * Zod → JSON Schema (діалект 2020-12 = OpenAPI 3.1). `input` — для тіл і квері (що можна надіслати,
 * до трансформацій), `output` — для відповідей. Перевірки, які JSON Schema не виражає (refine, transform),
 * описані текстом в операції; невідповідність ловить сам API — 400 з `fields`.
 */
export function zodToJsonSchema(schema: z.ZodType, io: Io): JsonSchema {
  return tidy(z.toJSONSchema(schema, { io, unrepresentable: 'any' })) as JsonSchema;
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

/** Квері-схема з контрактів → параметри `in: query`. Масиви — через кому (`status=NEW,CONFIRMED`). */
function queryParameters(schema: z.ZodType, descriptions: Record<string, string>): JsonSchema[] {
  const json = zodToJsonSchema(schema, 'input');
  const properties = (json.properties ?? {}) as Record<string, JsonSchema>;
  const required = new Set((json.required ?? []) as string[]);
  return Object.entries(properties).map(([name, prop]) => ({
    name,
    in: 'query',
    required: required.has(name),
    ...(descriptions[name] && { description: descriptions[name] }),
    schema: prop,
    ...(prop.type === 'array' && { style: 'form', explode: false }),
  }));
}

const pathParam = (name: string, description: string) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'string' },
});

const STATUS_BY_CODE: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: '400',
  UNAUTHORIZED: '401',
  FORBIDDEN: '403',
  NOT_FOUND: '404',
  CONFLICT: '409',
  RATE_LIMITED: '429',
  INTERNAL: '500',
};

/** Відповідь-помилка у форматі ApiError з прикладом. */
function error(description: string, example: ApiError): [string, JsonSchema] {
  return [
    STATUS_BY_CODE[example.code],
    {
      description,
      content: { 'application/json': { schema: ref('ApiError'), example } },
    },
  ];
}

/** Поля помилки, які `ZodValidationPipe` поверне на `invalid`. Валідний приклад — помилка розробника. */
function invalidFields(schema: z.ZodType, invalid: unknown): Record<string, string> {
  const result = schema.safeParse(invalid);
  if (result.success) throw new Error('OpenAPI: приклад помилки 400 проходить валідацію');
  return zodIssuesToFields(result.error.issues);
}

const errors = {
  /**
   * Приклад 400 — не вигаданий текст, а те, що API справді відповість: `invalid` проганяється тією ж
   * Zod-схемою і тим самим `zodIssuesToFields`, що й у `ZodValidationPipe`.
   */
  validation: (description: string, schema: z.ZodType, invalid: unknown) =>
    error(description, {
      code: 'VALIDATION_ERROR',
      message: apiMessages.validation,
      fields: invalidFields(schema, invalid),
    }),
  unauthorized: (description = 'Немає сесії адміністратора або вона прострочена.') =>
    error(description, { code: 'UNAUTHORIZED', message: apiMessages.unauthorized }),
  forbidden: (description = 'Сесія є, але роль не ADMIN.') =>
    error(description, { code: 'FORBIDDEN', message: apiMessages.forbidden }),
  crossSite: () =>
    error(
      'Змінювальний запит прийшов з чужого сайту: заголовок `Origin` не збігається з адресою сайту (захист від CSRF).',
      { code: 'FORBIDDEN', message: authMessages.crossSite },
    ),
  notFound: (description: string, message: string) =>
    error(description, { code: 'NOT_FOUND', message }),
  conflict: (description: string, message: string) =>
    error(description, { code: 'CONFLICT', message }),
  adminWriteForbidden: () =>
    error(
      'Роль не ADMIN або запит прийшов з чужого сайту (`Origin` не збігається з адресою сайту).',
      {
        code: 'FORBIDDEN',
        message: apiMessages.forbidden,
      },
    ),
  rateLimited: (description: string) =>
    error(description, { code: 'RATE_LIMITED', message: apiMessages.rateLimited }),
};

/** Відповіді операції. Повтор коду — помилка розробника (другий опис мовчки затер би перший). */
function responses(entries: [string, JsonSchema][]): Record<string, JsonSchema> {
  const out: Record<string, JsonSchema> = {};
  for (const [status, response] of entries) {
    if (out[status]) throw new Error(`OpenAPI: код ${status} описано двічі`);
    out[status] = response;
  }
  return out;
}

const json = (description: string, schema: JsonSchema, example?: unknown) => ({
  description,
  content: { 'application/json': { schema, ...(example !== undefined && { example }) } },
});

const body = (schema: JsonSchema, example: unknown) => ({
  required: true,
  content: { 'application/json': { schema, example } },
});

const admin = { security: [{ adminSession: [] }], tags: ['Адмінка: заявки'] };

/** Приклад тіла POST /bookings (сідові філія й послуги). Тест перевіряє, що його приймає createBookingSchema. */
export const createBookingExample: CreateBookingInput = {
  branchSlug: 'obolon',
  serviceSlugs: ['engine-diagnostics'],
  startsAt: '2027-01-14T10:00:00+02:00',
  customer: { name: 'Олена', phone: '+380 67 123 45 67', email: 'olena@gmail.com' },
  car: { make: 'Toyota', model: 'Corolla', year: 2016, plate: 'AA1234BB' },
  comment: 'Стукає спереду справа на ямах.',
  consent: true,
};

export const loginExample: LoginInput = { email: 'admin@autohex.local', password: 'пароль' };

export type OpenApiOptions = { version?: string };

/** Повний документ OpenAPI. Будується один раз під час старту API. */
export function buildOpenApiDocument(options: OpenApiOptions = {}): JsonSchema {
  return {
    openapi: '3.1.0',
    info: {
      title: 'AutoHex API',
      version: options.version ?? '1.0.0',
      description: [
        'API мережі автосервісів AutoHex: каталог послуг, філії, вільний час, онлайн-запис без реєстрації',
        'і обробка заявок в адмінці.',
        '',
        '**Як звертатися.** Браузер ходить в API через сайт: `https://<домен-сайту>/api/...` — тоді cookie сесії',
        'і захист від CSRF працюють так само, як на сайті. «Try it out» на цій сторінці шле запити на ту саму адресу,',
        'з якої її відкрито, тож змінювальні запити (POST, PATCH) пробуйте зі сторінки `/api/docs` на домені сайту.',
        '',
        '**Помилки** — завжди JSON `ApiError`: `code` для програми, `message` українською для людини,',
        '`fields` — тексти помилок окремих полів (шлях через крапку, напр. `customer.phone`).',
        'В операціях описано коди 400, 401, 403, 404, 409 і 429, які API справді повертає. Будь-який запит може',
        'також отримати 500 `INTERNAL` (напр. недоступна база) — окремо в операціях не повторюється.',
        '',
        `**Адмінка.** Ендпоінти \`/admin/*\` і \`/auth/me\` потребують cookie \`${SESSION_COOKIE}\`, яку ставить`,
        '`POST /auth/login`. Без сесії — 401, з сесією не адміністратора — 403.',
        '',
        '**Час** — ISO 8601 зі зміщенням; бізнес-час — Europe/Kyiv.',
      ].join('\n'),
    },
    // Відносна адреса: документ лежить у `<база>/docs/openapi.json`, тож `..` — це корінь API
    // і напряму (`/`), і через сайт (`/api/`), D-702.
    servers: [{ url: '..', description: 'Той самий API, з якого відкрито документацію' }],
    tags: [
      { name: 'Службове', description: 'Стан API' },
      { name: 'Послуги', description: 'Каталог послуг і цін' },
      { name: 'Філії', description: 'Філії, графік і вільний час' },
      { name: 'Запис', description: 'Онлайн-запис без реєстрації' },
      { name: 'Вхід', description: 'Сесія адміністратора' },
      { name: 'Адмінка: заявки', description: 'Обробка заявок адміністратором' },
    ],
    paths: {
      '/health': {
        get: {
          tags: ['Службове'],
          operationId: 'getHealth',
          summary: 'Стан API і бази даних',
          description:
            'Для health check хостингу. Завжди 200: недоступність БД видно з `db: "down"`.',
          responses: { 200: json('API працює', ref('HealthResponse')) },
        },
      },
      '/services': {
        get: {
          tags: ['Послуги'],
          operationId: 'listServices',
          summary: 'Каталог послуг',
          description:
            'Категорії й послуги в порядку показу. Лише активні послуги, без порожніх категорій. Ціни — за роботу, цілі гривні; `priceType: FROM` — «від».',
          responses: { 200: json('Каталог', ref('ServicesResponse')) },
        },
      },
      '/branches': {
        get: {
          tags: ['Філії'],
          operationId: 'listBranches',
          summary: 'Список філій',
          description:
            'Активні філії з графіком. `isOpenNow` і `todayLabel` рахуються за київським часом.',
          responses: { 200: json('Філії', { type: 'array', items: ref('Branch') }) },
        },
      },
      '/branches/{slug}': {
        get: {
          tags: ['Філії'],
          operationId: 'getBranch',
          summary: 'Філія за slug',
          parameters: [pathParam('slug', 'Ідентифікатор філії в адресі, напр. `obolon`')],
          responses: responses([
            ['200', json('Філія', ref('Branch'))],
            errors.notFound('Такої філії немає або її вимкнено', branchMessages.notFound),
          ]),
        },
      },
      '/branches/{slug}/slots': {
        get: {
          tags: ['Філії'],
          operationId: 'listSlots',
          summary: 'Вільний час для запису',
          description:
            'Слоти по 30 хвилин на `days` днів, починаючи з `from`. `available: false` — слот минув, до нього менше 2 годин або він заповнений.',
          parameters: [
            pathParam('slug', 'Ідентифікатор філії'),
            ...queryParameters(slotsQuerySchema, {
              from: 'Перший день, РРРР-ММ-ДД за київським часом. За замовчуванням — сьогодні.',
              days: 'Скільки днів повернути.',
            }),
          ],
          responses: responses([
            ['200', json('Дні зі слотами', ref('SlotsResponse'))],
            errors.validation('Невірна дата чи кількість днів', slotsQuerySchema, {
              from: '2027-02-30',
            }),
            errors.notFound('Такої філії немає', bookingMessages.branchNotFound),
          ]),
        },
      },
      '/bookings': {
        post: {
          tags: ['Запис'],
          operationId: 'createBooking',
          summary: 'Записатися на ремонт',
          description: [
            'Створює заявку зі статусом `NEW` і надсилає листи клієнту (якщо вказано email) і філії.',
            '',
            '- Телефон приймається в будь-якому звичному вигляді («067 123 45 67», «+38 (067) 123-45-67») і зберігається як `+380XXXXXXXXX`.',
            '- `consent` має бути `true`. `website` — приховане поле від ботів: заповнене → 201 без збереження.',
            '- `startsAt` — початок вільного слоту з `GET /branches/{slug}/slots`.',
            `- Заголовок \`${IDEMPOTENCY_KEY_HEADER}\`: повтор з тим самим ключем протягом 24 годин повертає ту саму заявку, а не створює другу.`,
            '- Ліміти: 5 заявок на годину з однієї IP-адреси і 3 на годину на один номер телефону.',
          ].join('\n'),
          parameters: [
            {
              name: IDEMPOTENCY_KEY_HEADER,
              in: 'header',
              required: false,
              description: 'Ключ повтору запиту: 8–100 символів A–Z, a–z, 0–9, «-», «_».',
              schema: { type: 'string', pattern: IDEMPOTENCY_KEY_PATTERN.source },
            },
          ],
          requestBody: body(ref('CreateBookingRequest'), createBookingExample),
          responses: responses([
            ['201', json('Заявку створено', ref('CreateBookingResponse'))],
            errors.validation(
              'Невірні поля форми, послуги вже немає в прайсі або невалідний ключ повтору',
              createBookingSchema,
              {
                ...createBookingExample,
                customer: { ...createBookingExample.customer, phone: '12345' },
                consent: false,
              },
            ),
            errors.crossSite(),
            errors.notFound('Такої філії немає', bookingMessages.branchNotFound),
            errors.conflict(
              `Час щойно зайняли або він уже недоступний (у тексті — найближчі вільні), чи той самий телефон уже записаний на цей час («${duplicateBookingMessage('AH-1042')}»)`,
              slotTakenMessage('10:00, 10:30'),
            ),
            errors.rateLimited('Перевищено ліміт заявок з IP-адреси чи на номер телефону'),
          ]),
        },
      },
      '/bookings/public/{token}': {
        get: {
          tags: ['Запис'],
          operationId: 'getPublicBooking',
          summary: 'Заявка за публічним токеном',
          description:
            'Для сторінки «Ви записані». Токен приходить у відповіді `POST /bookings`. Без телефону й email клієнта.',
          parameters: [pathParam('token', 'Публічний токен заявки')],
          responses: responses([
            ['200', json('Заявка', ref('PublicBooking'))],
            errors.notFound('Токен не знайдено', bookingMessages.bookingNotFound),
          ]),
        },
      },
      '/bookings/public/{token}/calendar.ics': {
        get: {
          tags: ['Запис'],
          operationId: 'getBookingCalendar',
          summary: 'Подія для календаря (.ics)',
          description: 'Файл iCalendar для кнопки «Додати в календар».',
          parameters: [pathParam('token', 'Публічний токен заявки')],
          responses: responses([
            [
              '200',
              {
                description: 'Файл події',
                content: { 'text/calendar': { schema: { type: 'string' } } },
              },
            ],
            errors.notFound('Токен не знайдено', bookingMessages.bookingNotFound),
          ]),
        },
      },
      '/auth/login': {
        post: {
          tags: ['Вхід'],
          operationId: 'login',
          summary: 'Вхід адміністратора',
          description: `Успіх — cookie \`${SESSION_COOKIE}\` (httpOnly, SameSite=Lax, ${SESSION_TTL_DAYS} днів, подовжується під час роботи). Ліміти: 10 спроб за 15 хвилин на email з однієї IP-адреси і 50 невдалих спроб з IP.`,
          requestBody: body(ref('LoginRequest'), loginExample),
          responses: responses([
            [
              '200',
              {
                ...json('Вхід виконано', ref('AuthResponse')),
                headers: {
                  'Set-Cookie': {
                    description: `\`${SESSION_COOKIE}=<токен>; Max-Age=${SESSION_TTL_MS / 1000}; Path=/; HttpOnly; SameSite=Lax\`; у production ще й \`Secure\`. Max-Age оновлюється, поки адміністратор працює.`,
                    schema: { type: 'string' },
                  },
                },
              },
            ],
            errors.validation('Порожній чи невірний email або пароль', loginSchema, {
              email: 'admin',
              password: 'пароль',
            }),
            error('Невірний email або пароль (однаковий текст для обох випадків)', {
              code: 'UNAUTHORIZED',
              message: authMessages.invalidCredentials,
            }),
            errors.crossSite(),
            errors.rateLimited('Забагато спроб входу'),
          ]),
        },
      },
      '/auth/logout': {
        post: {
          tags: ['Вхід'],
          operationId: 'logout',
          summary: 'Вихід',
          description: 'Видаляє сесію й очищає cookie. Без сесії — теж 204.',
          responses: responses([
            ['204', { description: 'Сесію завершено' }],
            // Тіло не потрібне, але JSON-парсер спільний: зламаний JSON з `content-type: application/json` → 400.
            error('Тіло з `content-type: application/json` не є коректним JSON', {
              code: 'VALIDATION_ERROR',
              message: apiMessages.badJson,
              fields: {},
            }),
            errors.crossSite(),
          ]),
        },
      },
      '/auth/me': {
        get: {
          tags: ['Вхід'],
          operationId: 'getMe',
          summary: 'Поточний користувач',
          security: [{ adminSession: [] }],
          responses: responses([
            ['200', json('Користувач сесії', ref('AuthResponse'))],
            errors.unauthorized('Немає сесії або вона прострочена'),
          ]),
        },
      },
      '/admin/bookings': {
        get: {
          ...admin,
          operationId: 'listAdminBookings',
          summary: 'Список заявок з фільтрами',
          description:
            'Сторінками, з лічильниками для табів статусів (`counts` — за тими самими філією, датами й пошуком, але без фільтра статусу).',
          parameters: queryParameters(adminBookingsQuerySchema, {
            status: 'Статуси через кому, напр. `NEW,CONFIRMED`. Без параметра — усі.',
            branch: 'slug філії',
            dateFrom: 'Дата візиту від (включно), РРРР-ММ-ДД за київським часом',
            dateTo: 'Дата візиту до (включно), не раніше `dateFrom`',
            q: 'Пошук: номер заявки, 4+ цифри телефону або ім’я',
            page: 'Номер сторінки',
            pageSize: 'Заявок на сторінці',
            sort: 'Сортування; «-» — від нових до старих',
          }),
          responses: responses([
            ['200', json('Сторінка заявок', ref('AdminBookingList'))],
            errors.validation('Невірний фільтр', adminBookingsQuerySchema, {
              dateFrom: '2027-01-14',
              dateTo: '2027-01-10',
            }),
            errors.unauthorized(),
            errors.forbidden(),
          ]),
        },
      },
      '/admin/bookings/{id}': {
        get: {
          ...admin,
          operationId: 'getAdminBooking',
          summary: 'Картка заявки',
          description: 'Повні дані клієнта, авто, послуги, нотатка й історія статусів.',
          parameters: [pathParam('id', 'id заявки')],
          responses: responses([
            ['200', json('Заявка', ref('AdminBooking'))],
            errors.unauthorized(),
            errors.forbidden(),
            errors.notFound('Такої заявки немає', adminBookingMessages.notFound),
          ]),
        },
        patch: {
          ...admin,
          operationId: 'updateAdminBooking',
          summary: 'Нотатка або перенесення часу',
          description:
            'Хоча б одне з полів. `adminNote: null` чи порожній рядок — видалити нотатку. `startsAt` — новий вільний слот; виконану чи скасовану заявку перенести не можна.',
          parameters: [pathParam('id', 'id заявки')],
          requestBody: body(ref('UpdateAdminBookingRequest'), {
            adminNote: 'Клієнт просив передзвонити ввечері',
          }),
          responses: responses([
            ['200', json('Оновлена заявка', ref('AdminBooking'))],
            errors.validation('Немає змін або нотатка задовга', updateAdminBookingSchema, {}),
            errors.unauthorized(),
            errors.adminWriteForbidden(),
            errors.notFound('Такої заявки немає', adminBookingMessages.notFound),
            errors.conflict(
              'Час зайнятий чи недоступний, заявка в кінцевому статусі або її щойно змінив інший адміністратор',
              adminBookingMessages.rescheduleFinal,
            ),
          ]),
        },
      },
      '/admin/bookings/{id}/status': {
        patch: {
          ...admin,
          operationId: 'changeAdminBookingStatus',
          summary: 'Змінити статус заявки',
          description: [
            'Дозволені переходи: `NEW` → `CONFIRMED` | `CANCELLED`; `CONFIRMED` → `IN_PROGRESS` | `CANCELLED`;',
            '`IN_PROGRESS` → `DONE` | `CANCELLED`. `DONE` і `CANCELLED` — кінцеві.',
            '`note` — причина (для скасування), до 500 символів. Клієнт отримує лист про підтвердження чи скасування.',
          ].join('\n'),
          parameters: [pathParam('id', 'id заявки')],
          requestBody: body(ref('ChangeBookingStatusRequest'), { status: 'CONFIRMED' }),
          responses: responses([
            ['200', json('Заявка з новим статусом', ref('AdminBooking'))],
            errors.validation('Невідомий статус або задовга причина', changeBookingStatusSchema, {
              status: 'ARCHIVED',
            }),
            errors.unauthorized(),
            errors.adminWriteForbidden(),
            errors.notFound('Такої заявки немає', adminBookingMessages.notFound),
            errors.conflict(
              'Перехід не дозволено, заявка в кінцевому статусі або її щойно змінив інший адміністратор',
              finalStatusMessage('DONE'),
            ),
          ]),
        },
      },
    },
    components: {
      securitySchemes: {
        adminSession: {
          type: 'apiKey',
          in: 'cookie',
          name: SESSION_COOKIE,
          description: `Cookie сесії, яку ставить \`POST /auth/login\`. Браузер надсилає її сам; httpOnly — з JavaScript не читається.`,
        },
      },
      schemas: {
        ApiError: zodToJsonSchema(apiErrorSchema, 'output'),
        HealthResponse: zodToJsonSchema(healthResponseSchema, 'output'),
        ServicesResponse: zodToJsonSchema(servicesResponseSchema, 'output'),
        Branch: zodToJsonSchema(branchSchema, 'output'),
        SlotsResponse: zodToJsonSchema(slotsResponseSchema, 'output'),
        CreateBookingRequest: zodToJsonSchema(createBookingSchema, 'input'),
        CreateBookingResponse: zodToJsonSchema(createBookingResponseSchema, 'output'),
        PublicBooking: zodToJsonSchema(publicBookingSchema, 'output'),
        LoginRequest: zodToJsonSchema(loginSchema, 'input'),
        AuthResponse: zodToJsonSchema(authResponseSchema, 'output'),
        AdminBookingList: zodToJsonSchema(adminBookingListSchema, 'output'),
        AdminBooking: zodToJsonSchema(adminBookingSchema, 'output'),
        ChangeBookingStatusRequest: zodToJsonSchema(changeBookingStatusSchema, 'input'),
        UpdateAdminBookingRequest: zodToJsonSchema(updateAdminBookingSchema, 'input'),
      },
    },
  };
}
