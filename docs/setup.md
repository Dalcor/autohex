# Налаштування: локально, ключі, деплой

> Секрети ніколи не комітяться. У репозиторії — лише `.env.example`. Агентам заборонено читати `.env*`
> (хук `.claude/hooks/block-env-read.sh`).

## Локальний запуск

```sh
nvm use                         # Node 24 (працює й на 22.12+/26)
npm install                     # якщо npm ≥ 11.16 попросить — npm approve-scripts (prisma, @swc/core, esbuild)
cp .env.example .env            # для docker compose
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
npm run db:up                   # PostgreSQL 17 у Docker на :5432
npm run db:migrate              # міграції в базу з DATABASE_URL (нова: npm run db:migrate -- --name <id>-<що>)
npm run db:seed                 # демо-дані (філії, послуги, адміністратор — з’являються з M1, M2, M4)
npm run dev                     # web :3000, api :4000
```

Перевірки: `npm run check` (typecheck + lint + тести), `npm run build`, `npm run e2e`.
Інтеграційні тести API (`apps/api/src/**/*.test.ts` з `test/test-db.ts`, напр. `GET /services`) працюють на справжньому
PostgreSQL, кожен набір — у власній базі, яку сам створює і скидає (D-107):

- без `TEST_DATABASE_URL` назва йде від теки робочої копії: `autohex-m1` → `autohex_m1_services_test`,
  `autohex-step1` → `autohex_step1_services_test`, CI (`autohex`) → `autohex_services_test` — паралельні worktree не перетинаються
  без жодних налаштувань;
- з `TEST_DATABASE_URL=…/autohex_m1_test` — `autohex_m1_services_test` (сервер і логін теж звідти);
- на весь набір береться `pg_advisory_lock` за назвою бази: два одночасні `npm run check` в одній копії чекають один одного, а не стирають базу.

Тому для `npm run check` потрібен запущений PostgreSQL (`npm run db:up`); без нього тести падають з повідомленням
«PostgreSQL недоступний… запустіть `npm run db:up`».
Усі зовнішні сервіси за замовчуванням — **mock**: проєкт повністю працює без жодного ключа.

API в dev-режимі запускається через `tsc --watch` + `node --watch dist/main.js` (`apps/api/scripts/dev.mjs`), а не `tsx`:
esbuild не емітить метадані декораторів, і DI NestJS тихо підставляє `undefined` (D-033).

### Порти й база через змінні оточення

| Змінна              | За замовчуванням                                           | Хто читає                                                                                                                                       |
| ------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `WEB_PORT`          | `3000`                                                     | `next dev` / `next start`, Playwright; API — для CORS: `http://localhost:${WEB_PORT}` перемагає `WEB_ORIGIN`                                    |
| `API_PORT` / `PORT` | `4000`                                                     | API: `API_PORT` з команди має пріоритет над `PORT`; `PORT` задає Render (D-041)                                                                 |
| `API_URL`           | —                                                          | web (rewrite `/api/*`, `serverApiFetch`): `API_PORT` → `http://localhost:${API_PORT}`, інакше `API_URL`, інакше `http://localhost:4000` (D-041) |
| `WEB_ORIGIN`        | —                                                          | API, CORS у production; локально `WEB_PORT` має пріоритет                                                                                       |
| `DATABASE_URL`      | `postgresql://autohex:autohex@localhost:5432/autohex`      | API, `db:migrate`, `db:seed`                                                                                                                    |
| `TEST_DATABASE_URL` | `postgresql://autohex:autohex@localhost:5432/autohex_test` | `db:reset:test`, e2e                                                                                                                            |
| `TRUST_PROXY_HOPS`  | `0`                                                        | API: скільки проксі перед ним (IP клієнта для rate limit, D-035)                                                                                |

`API_URL` для `next start` треба задати **під час `next build`**: rewrite фіксується в збірці.

Порти локально задаються **лише в команді**, не в `apps/api/.env` і `apps/web/.env.local`: змінні з команди
перемагають файли, `API_PORT` перемагає і `PORT`, і `API_URL`, а `WEB_PORT` — `WEB_ORIGIN` (D-041). `npm run dev` запускає API і web
паралельно з префіксами `[api]`/`[web]`; якщо один з них падає (зайнятий порт, немає бази), зупиняється все з кодом помилки.

### Паралельні модулі в окремих worktree (D-030)

Кожен модуль — свій worktree, свої порти `31NN`/`41NN` і своя база `autohex_<id>` в одному Postgres з docker compose
(перевірено 2026-12-21: з `PORT=4000` і `API_URL=http://localhost:4000` в оточенні API все одно слухає `API_PORT`, а web проксіює туди):

```sh
docker exec autohex-step1-postgres-1 createdb -U autohex autohex_m1   # dev-база модуля
API_PORT=4101 WEB_PORT=3101 DATABASE_URL=postgresql://autohex:autohex@localhost:5432/autohex_m1 npm run dev
WEB_PORT=3101 API_PORT=4101 TEST_DATABASE_URL=postgresql://autohex:autohex@localhost:5432/autohex_m1_test npm run e2e
```

### E2E

`npm run e2e` сам піднімає обидва сервери (`apps/web/playwright.config.ts`, `webServer`):

1. API: збірка contracts і api → `db:reset:test` (порожня схема → `prisma migrate deploy` → сід) → `NODE_ENV=test node dist/main.js`
   на `API_PORT` з `DATABASE_URL=TEST_DATABASE_URL`. Лише в `NODE_ENV=test` працюють заголовок `x-test-now`,
   `GET /__test__/mail` і `POST /__test__/reset`.
2. Web: `next dev` (у CI — `next start`) на `WEB_PORT` з `API_PORT` — rewrite `/api/*` веде на цей API (`resolveApiUrl`).

Якщо на цих портах уже щось слухає, Playwright його перевикористає (поза CI) — тоді API має бути запущений з `NODE_ENV=test`.
`db:reset:test` відмовляється працювати з базою, чия назва не закінчується на `_test` (D-036).
Фікстури (`apps/web/e2e/fixtures.ts`): `resetDb`, `freezeTime` (за замовчуванням ср 2027-01-13 09:10, Київ), `readMail`,
`adminPage` (сторінка з увійденим адміністратором `admin@autohex.local`; вхід через `POST /api/auth/login`, M4),
`loginAsAdmin(page)` і `ADMIN` для власних сценаріїв. `POST /__test__/customer-session` дає сесію клієнта (роль CUSTOMER) для перевірки 403. Тести йдуть в один потік, бо ділять тестову базу (D-037).

## Ключі зовнішніх сервісів

Щоб увімкнути реальний сервіс — постав `*_PROVIDER=real` і заповни ключі. Без ключів при `real` API не стартує з явним повідомленням.

| Змінна                                                            | Де                  | Для чого                                                                                                                                        | Де отримати                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                    | api                 | PostgreSQL                                                                                                                                      | Локально — docker compose. Прод: Render → New → PostgreSQL → _Internal Database URL_ (або Neon)                                                                                                                                                                                                      |
| `SESSION_SECRET`                                                  | api                 | підпис службових токенів                                                                                                                        | `openssl rand -base64 48`                                                                                                                                                                                                                                                                            |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`                     | api (лише для сиду) | перший адміністратор (`npm run db:seed`, див. «Перший адміністратор»); у production без них адміністратор не створюється                        | email власника і довгий випадковий пароль (`openssl rand -base64 24`); зміна пароля — новий `ADMIN_PASSWORD` + сід (D-401)                                                                                                                                                                           |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | api                 | вхід через Google (M10)                                                                                                                         | console.cloud.google.com → APIs & Services → OAuth consent screen (External, scopes `openid email profile`) → Credentials → Create OAuth client ID → _Web application_. Authorized redirect URI: `https://<домен-сайту>/api/auth/google/callback` і `http://localhost:3000/api/auth/google/callback` |
| `RESEND_API_KEY`, `MAIL_FROM`                                     | api                 | листи (M6, M10)                                                                                                                                 | resend.com → Domains → додати домен і DNS-записи (SPF, DKIM) → API Keys → _Sending access_                                                                                                                                                                                                           |
| `TURBOSMS_TOKEN`, `TURBOSMS_SENDER`                               | api                 | SMS (M11)                                                                                                                                       | turbosms.ua → кабінет → _Розробникам_ → API-токен; альфа-ім’я `AutoHex` реєструється окремо (кілька днів)                                                                                                                                                                                            |
| `NEXT_PUBLIC_MAP_TILE_URL`                                        | web                 | тайли карти (M7)                                                                                                                                | Прод: maptiler.com → Account → API keys → URL `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=…` (ключ публічний за природою — обмеж за доменом у кабінеті MapTiler)                                                                                                                   |
| `API_URL`                                                         | —                   | web (rewrite `/api/*`, `serverApiFetch`): `API_PORT` → `http://localhost:${API_PORT}`, інакше `API_URL`, інакше `http://localhost:4000` (D-041) |
| `WEB_ORIGIN`                                                      | —                   | API, CORS у production; локально `WEB_PORT` має пріоритет                                                                                       |
| `NEXT_PUBLIC_SITE_URL`                                            | web                 | канонічні URL, посилання в листах                                                                                                               | домен Vercel або власний                                                                                                                                                                                                                                                                             |

## Деплой (робить власник, агенти лише готують конфіги)

**API → Render.** New → Web Service → репозиторій, Root Directory: порожньо (монорепо),
Build: `npm ci && npm run build -w @autohex/contracts && npm run build -w @autohex/api && npm run db:deploy -w @autohex/api`,
Start: `npm run start -w @autohex/api`, Health Check Path: `/health`, Node 24. Env — з таблиці вище (`*_PROVIDER`, `DATABASE_URL`, `SESSION_SECRET`, `WEB_ORIGIN`, `TRUST_PROXY_HOPS=2`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`). `NODE_ENV=production` — тестових маршрутів `/__test__` тоді немає.
Безкоштовний план Render «засинає» — перший запит після простою ~30–50 с (див. питання власнику).

**Перший адміністратор (після першого деплою API).** Міграції Render запускає сам (`db:deploy` у Build), сід — ні.
Адміністратора створює власник одним із двох способів, з **власними** `ADMIN_EMAIL` і `ADMIN_PASSWORD` (довгий випадковий пароль,
напр. `openssl rand -base64 24`; локальний `admin-local-only` з `.env.example` сід у production і в нелокальну базу не пише — D-411):

- Render → сервіс API → _Shell_ (змінні `ADMIN_*` уже задані в Environment): `npm run db:seed -w @autohex/api`;
- або локально, без `apps/api/.env`:
  `NODE_ENV=production DATABASE_URL='<External Database URL з Render>' ADMIN_EMAIL='<email>' ADMIN_PASSWORD='<пароль>' ADMIN_NAME='<ім’я>' npm run db:seed`.

Сід ідемпотентний. **Змінити пароль:** новий `ADMIN_PASSWORD` в Environment → той самий сід; хеш оновиться, усі сесії цього
адміністратора закриються (D-401). Зміна `ADMIN_EMAIL` створює ще одного адміністратора, старий запис лишається з роллю ADMIN —
у v1 його прибирають вручну в БД (`DELETE FROM "User" WHERE email = '…'`; сесії видаляться каскадом).

**Обмеження входу в адмінку:** змінювальні запити приймаються лише з origin `WEB_ORIGIN` (D-403). На preview-деплоях Vercel
(`*-git-*.vercel.app`) вхід отримає 403 «Запит прийшов не зі сторінки AutoHex…» — адмінку перевіряють на основному домені.

**Перед запуском сайту:** юрист перевіряє `/privacy` (`apps/web/src/app/privacy/page.tsx`), після цього власник прибирає
примітку «Шаблон документа: потребує перевірки юристом» і оновлює дату редакції.

**Web → Vercel.** Import Project → Root Directory `apps/web`, Framework Next.js, Install Command `cd ../.. && npm ci`,
Build Command `cd ../.. && npm run build -w @autohex/contracts && npm run build -w @autohex/web`. Env: `API_URL` (потрібен уже під час збірки — rewrite `/api/*`), `NEXT_PUBLIC_*`.

**GitHub.** Захист гілки `master`: обов’язковий зелений CI, PR-рев’ю. Агенти не пушать у `master`.

## Зображення через Gemini API

Два способи, обробка спільна. Місця, розміри й промпти — [image-prompts.md](image-prompts.md).

### Ключ (лише особистий акаунт)

1. Увійди в **Google AI Studio** (aistudio.google.com) **особистим** Google-акаунтом.
2. _Get API key_ → _Create API key_ → обери або створи окремий Google Cloud проєкт, напр. `autohex-images`.
3. **Ліміт витрат.** Генерація зображень платна. У Google Cloud Console цього проєкту: _Billing_ → _Budgets & alerts_ →
   _Create budget_ на невелику суму (напр. 5 $) зі сповіщеннями на 50/90/100 %. Додатково можна обмежити квоту запитів
   до Generative Language API (_APIs & Services_ → _Quotas_). Бюджет лише сповіщає, квота — зупиняє.
4. Ключ зберігай у менеджері паролів. **Ніколи** не вставляй його в код, коміти, issue чи чат з агентами.

### Передати ключ скрипту

Скрипт читає ключ лише зі змінної оточення `GEMINI_API_KEY` і нікуди його не друкує.

```sh
# з менеджера паролів (1Password CLI як приклад)
GEMINI_API_KEY="$(op read op://Personal/Gemini/credential)" npm run images:generate -- --only hero-workshop

# або з локального файлу .env у корені (він у .gitignore; шаблон — .env.example)
npx tsx --env-file=.env scripts/generate-images.ts --only hero-workshop
```

Модель за замовчуванням — `gemini-nano-banana-3` (Nano Banana 3, перевірено за документацією Gemini API 2026-12-21).
Якщо Google перейменує модель — задай `GEMINI_IMAGE_MODEL`, код міняти не треба. Розмір — `GEMINI_IMAGE_SIZE` (`1K`/`2K`/`4K`, за замовчуванням `2K`).

### Запуск

| Крок               | Через API                                                                                                | Вручну                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1. Перевірити план | `npm run images:generate -- --dry-run` (без ключа і без запитів)                                         | —                                                                                                       |
| 2. Згенерувати     | `npm run images:generate` або `-- --only <slot>`; 3 варіанти на слот у `assets/images/raw/<slot>/`       | Застосунок Gemini: префікс + сцена з image-prompts.md; файли `assets/images/raw/<slot>/<slot>-v1.png` … |
| 3. Обрати          | `assets/images/selection.json`: `{ "<slot>": "<slot>-v2.png" }`                                          | те саме                                                                                                 |
| 4. Обробити        | `npm run images:process` (або `-- --only <slot>`) → WebP потрібних розмірів у `apps/web/public/images/…` | те саме                                                                                                 |
| 5. Перевірити      | `npm run e2e -- e2e/design-probe.spec.ts`, переглянути скріншоти, закомітити WebP і `selection.json`     | те саме                                                                                                 |

Сирі варіанти (`assets/images/raw/`) у git не потрапляють — лише оброблені WebP і `selection.json`.
