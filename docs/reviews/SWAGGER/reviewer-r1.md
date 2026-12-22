# SWAGGER — рев’ю reviewer, коло 1

Задача: SWAGGER (документація API, додаткова задача власника) — **ПРИЙНЯТО**

Гілка `module/swagger`, diff `autohex-step1...HEAD` (6 комітів, eb16852…56da68e). Дата: 2026-12-22.

## Перевірки

- `npm run check` — зелено (API 146 тестів, з них 12 у `apps/api/src/docs/openapi.test.ts`; web 99; root 15).
- `npm run build` — зелено; у `apps/api/dist/docs/` лише `api-docs.js`, `openapi.js` (+ map), тестів у збірці немає.
- Production-збірка вручну (`NODE_ENV=production node apps/api/dist/main.js`, API_PORT=4109): `/docs`, `/docs/openapi.json`,
  `/docs/init.js`, `swagger-ui-bundle.js`, `swagger-ui.css`, favicon — 200; `/docs/index.html`, `/docs/swagger-initializer.js`,
  `/docs/../package.json`, `/__test__/mail` — 404 ApiError; `/docs/` → 301 `../docs`. CSP/nosniff/no-referrer/DENY — лише на `/docs*`,
  `/health` без CSP. Статика з `swagger-ui-dist` (залежність, у lockfile 5.36.0), `require.resolve` працює з `dist/`.
- Через сайт (`API_PORT=4109 WEB_PORT=3109 npm run dev`): `/api/docs*` — 200 із тими самими заголовками; `/api/docs/` → 308 (Next).
  `POST /api/auth/login` з Origin сайту проходить перевірку Origin (не 403), напряму з Origin API — 403; `POST /docs` — 404.
- Тест розбіжності маршрутів перевірено зондом (тимчасовий тест у scratchpad, репозиторій не змінювався): нові `GET /extra` і
  `POST /admin/reports` потрапляють у список маршрутів і валять `toEqual` з документом — тест працює.
- Ідемпотентність (eb16852): шаблон `/^[A-Za-z0-9_-]{8,100}$/` перенесено без змін, без прапора `g` (`.test` без стану),
  перевірка в `BookingsService.checkKey` та сама — поведінка API для клієнтів не змінилась.
- Безпека: маршрути документації — лише GET на фіксовані шляхи до `sameOriginOnly`; Origin-перевірку, JSON-парсер, CORS,
  rate limit (guard на маршрутах) не зачеплено. `sendFile` — лише 3 файли з білого списку, обходу шляху немає. Helmet у проєкті
  не було й немає (D-704). У документі немає `/__test__`, `x-test-now`, секретів; приклад входу — локальне `admin@autohex.local`
  з `.env.example` і фіктивний пароль. `git grep` на секрети, `any`, `@ts-ignore`, `eslint-disable`, `console.log` у diff — чисто.
- Render: `buildFilter` уже містить `apps/api/**`, `package-lock.json`; `npm ci` з кореня ставить `swagger-ui-dist`. Vercel: rewrite
  `/api/:path*` пропускає `/api/docs*` без змін у web.

## Зауваження (за пріоритетом)

1. [дрібниця] `docs/decisions.md` D-701 — «один пакет без транзитивних залежностей» неправда: `swagger-ui-dist` тягне
   `@scarf/scarf@1.4.0` з `postinstall` (телеметрія встановлень, `hasInstallScript: true` у lockfile). Блокує її лише політика
   `allowScripts` нових npm (локально npm 11.16); яку версію npm матимуть Render (`NODE_VERSION=24`) і Vercel — не гарантовано.
   → виправити формулювання D-701 і додати детерміноване вимкнення незалежно від версії npm: `"scarfSettings": { "enabled": false }`
   у кореневому `package.json` (або `SCARF_ANALYTICS=false` в оточенні збірки).
2. [дрібниця] `apps/api/src/bookings/bookings.service.ts:27` — після переносу шаблону лишився «осиротілий» JSDoc
   «Ключ ідемпотентності: UUID або…», який тепер стоїть над `TxResult` і описує не те → видалити (code-rules: без мертвого коду/коментарів).
3. [дрібниця] `apps/api/src/docs/openapi.ts:502-504` — приклад 400 для `PATCH /admin/bookings/{id}/status` має вигаданий текст
   `status: 'Невідомий статус'`; справжня відповідь — «Неправильна опція: очікується одне з "NEW"|…» (укр. локаль Zod).
   Аналогічно `openapi.ts:283` — рядок `'Дата у форматі РРРР-ММ-ДД'` продубльовано літералом, хоча є в контрактах
   (`adminBookingMessages.date` / текст у `slotsQuerySchema`). → брати тексти з контрактів або з `schema.safeParse(...)`
   прикладу, щоб приклади не розходились з API (мета D-706).
4. [дрібниця] `apps/api/src/docs/openapi.test.ts:58` — фільтр `methods.size > 5` відкидає шляхи з middleware. Зонд показав:
   новий `@Get()` на `@Controller('admin')` (зливається з middleware `/admin`) або `@All()` контролер тест не помітить.
   → відкидати шари middleware за ознакою (напр. `route.methods._all` / ім’я обробника), а не за кількістю методів; або
   хоча б записати обмеження в коментар.
5. [дрібниця] `apps/api/src/docs/openapi.ts:376` — опис `Set-Cookie` без `Max-Age` і `Secure` (в production cookie має `Secure`,
   `session-cookie.ts:44,50`) → доповнити.
6. [дрібниця] `apps/api/src/docs/api-docs.ts:263` — `swagger-ui-bundle.js`/`.css` кешуються на добу без версії в адресі, а
   `init.js` — `no-cache`; після оновлення `swagger-ui-dist` браузер може добу тримати старий бандл з новою ініціалізацією.
   → додати версію пакета в query (`docs/swagger-ui-bundle.js?v=5.36.0`) або `no-cache` з ETag.

Поза задачею (не блокує): невалідний `status` у тілі отримує загальний текст Zod, а не людський з контрактів — наявна поведінка API
до цієї гілки; адмінка такого статусу не надсилає.

Блокерів і важливих зауважень немає; вимоги власника виконано (OpenAPI 3.1 з контрактів, ApiError з реальними кодами, описи
українською, `adminSession` у cookie `ah_session`, `/docs` + `/docs/openapi.json`, через сайт `/api/docs`, `API_DOCS=off`
у setup.md і `.env.example`, тести).
