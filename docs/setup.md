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

Кожен зовнішній сервіс підключено через адаптер `mock | real` (D-017). На `mock` ключі не потрібні: сайт і адмінка працюють,
а справжні листи й SMS не надсилаються (mock-адаптер тримає їх лише в пам’яті API). Щоб увімкнути сервіс — постав `*_PROVIDER=real`
і заповни його ключі (на Render — _Environment_ сервісу `autohex-api`). Без ключів при `real` API не стартує з явним повідомленням.

**Що потрібно для v1 (M0–M6):**

| Сервіс                 | Потрібен для v1?                                              | Що без нього                                                                             |
| ---------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| GitHub, Render, Vercel | так — акаунти власника                                        | —                                                                                        |
| PostgreSQL             | так — створює Render Blueprint, `DATABASE_URL` підставляє сам | —                                                                                        |
| `SESSION_SECRET`       | так — Render генерує сам (`generateValue`)                    | —                                                                                        |
| **Resend** (пошта, M6) | так, для живих сповіщень                                      | `MAIL_PROVIDER=mock`: заявки приймаються, листи філії й клієнту не надсилаються          |
| Google OAuth (M10)     | ні — версія 1.2                                               | `AUTH_GOOGLE_PROVIDER=mock`                                                              |
| TurboSMS (M11)         | ні — версія 1.2                                               | `SMS_PROVIDER=mock`                                                                      |
| MapTiler (карта, M7)   | ні — версія 1.1; потрібен до публічного запуску карти         | публічний сервер OSM (лише для розробки, його правила забороняють продакшн-навантаження) |
| Gemini API             | ні — лише локальна генерація зображень                        | —                                                                                        |

**Resend — як отримати ключ (M6).** resend.com → Sign up (безкоштовний рівень достатній для однієї мережі сервісів) →
_Domains_ → _Add Domain_ → додати в DNS домену записи, які покаже Resend (SPF, DKIM), і дочекатися статусу _Verified_ →
_API Keys_ → _Create API Key_, доступ _Sending access_, лише цей домен → скопіювати ключ (показується один раз).
На Render: `MAIL_PROVIDER=real`, `RESEND_API_KEY=<ключ>`, `MAIL_FROM=AutoHex <no-reply@<домен>>`.
Без власного домену Resend надсилає лише на email власника акаунта — для справжніх клієнтів потрібен домен (див. «Домен — пізніше»).

| Змінна                                                            | Де                  | Для чого                                                                                                                 | Де отримати                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                    | api                 | PostgreSQL                                                                                                               | Локально — docker compose. Прод: Render Blueprint підставляє з бази `autohex-db` сам                                                                                                                                                                                                                 |
| `SESSION_SECRET`                                                  | api                 | підпис службових токенів                                                                                                 | Render генерує сам; вручну — `openssl rand -base64 48`                                                                                                                                                                                                                                               |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`                     | api (лише для сиду) | перший адміністратор (`npm run db:seed`, див. «Перший адміністратор»); у production без них адміністратор не створюється | email власника і довгий випадковий пароль (`openssl rand -base64 24`); зміна пароля — новий `ADMIN_PASSWORD` + сід (D-401)                                                                                                                                                                           |
| `WEB_ORIGIN`                                                      | api                 | CORS і перевірка `Origin` змінювальних запитів у production (D-403); локально `WEB_PORT` має пріоритет                   | адреса сайту на Vercel, напр. `https://autohex.vercel.app` — без слеша в кінці                                                                                                                                                                                                                       |
| `TRUST_PROXY_HOPS`                                                | api                 | rate limit бачить IP клієнта за Render і Vercel (D-035)                                                                  | у `render.yaml` уже `2`                                                                                                                                                                                                                                                                              |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | api                 | вхід через Google (M10)                                                                                                  | console.cloud.google.com → APIs & Services → OAuth consent screen (External, scopes `openid email profile`) → Credentials → Create OAuth client ID → _Web application_. Authorized redirect URI: `https://<домен-сайту>/api/auth/google/callback` і `http://localhost:3000/api/auth/google/callback` |
| `RESEND_API_KEY`, `MAIL_FROM`                                     | api                 | листи (M6, M10)                                                                                                          | див. «Resend — як отримати ключ» вище                                                                                                                                                                                                                                                                |
| `TURBOSMS_TOKEN`, `TURBOSMS_SENDER`                               | api                 | SMS (M11)                                                                                                                | turbosms.ua → кабінет → _Розробникам_ → API-токен; альфа-ім’я `AutoHex` реєструється окремо (кілька днів)                                                                                                                                                                                            |
| `API_URL`                                                         | web                 | куди Next проксіює `/api/*` і `serverApiFetch` (D-041); читається під час збірки                                         | адреса сервісу `autohex-api` на Render, напр. `https://autohex-api.onrender.com`                                                                                                                                                                                                                     |
| `NEXT_PUBLIC_SITE_URL`                                            | web                 | канонічні URL, посилання в листах                                                                                        | адреса сайту на Vercel або власний домен                                                                                                                                                                                                                                                             |
| `NEXT_PUBLIC_MAP_TILE_URL`                                        | web                 | тайли карти (M7)                                                                                                         | Прод: maptiler.com → Account → API keys → URL `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=…` (ключ публічний за природою — обмеж за доменом у кабінеті MapTiler)                                                                                                                   |

## Деплой (робить власник, агенти лише готують конфіги)

Схема: браузер → сайт на Vercel → `/api/*` (rewrite) → API на Render → PostgreSQL на Render. Браузер бачить лише домен сайту (D-004).
Конфіги в репозиторії: `render.yaml` (API і база), `apps/web/vercel.json` (сайт); їх перевіряє `scripts/lib/deploy-config.test.ts`.

**Перед початком:** код злитий у `master` на GitHub, CI зелений. Потрібні акаунти Render і Vercel з доступом до репозиторію.

**Крок 1. API і база → Render (Blueprint).** dashboard.render.com → _New_ → _Blueprint_ → вибрати репозиторій, гілка `master`.
Render прочитає `render.yaml` і покаже два ресурси: web service `autohex-api` і базу `autohex-db` (регіон Frankfurt, план Free).
Він попросить значення змінних із `sync: false`:

- `WEB_ORIGIN` — адреса сайту, якої ще немає. Впиши очікувану `https://autohex.vercel.app` (або назву, яку дасиш проєкту у Vercel); у кроці 4 її звіримо.
- `ADMIN_EMAIL` — твій email; `ADMIN_PASSWORD` — довгий випадковий пароль (`openssl rand -base64 24`), збережи його в менеджері паролів;
  `ADMIN_NAME` — ім’я в шапці адмінки (можна лишити порожнім → «Адміністратор»).

_Apply_. Render створить базу, потім збере API: `npm ci --include=dev` → збірка `@autohex/contracts` і `@autohex/api` →
`prisma migrate deploy` (міграції застосовуються на кожному деплої, D-602) → старт `node apps/api/dist/main.js`.
Сервіс вважається живим, коли `GET /health` відповідає. Решта змінних (`NODE_ENV=production`, `TRUST_PROXY_HOPS=2`, `SESSION_SECRET`,
`*_PROVIDER=mock`) уже задана в `render.yaml`.
Перевірка: відкрий `https://<адреса-сервісу>.onrender.com/health` → `{"status":"ok","db":"up"}`. Адресу сервісу скопіюй зі сторінки сервісу
(якщо назва зайнята, Render додасть до неї суфікс).
Далі API деплоїться сам після кожного коміту в `master`, коли CI зелений (`autoDeployTrigger: checksPass`), і лише якщо змінилися API,
contracts або залежності (`buildFilter`).

**Крок 2. Перший адміністратор і дані каталогу (один раз).** Міграції Render запускає сам, сід — ні. Сід створює адміністратора
з `ADMIN_*`, а також 3 філії і 20 послуг — без нього сайт порожній. На безкоштовному плані Render немає _Shell_, тому сід запускається
з твого комп’ютера:

1. Render → `autohex-db` → _Connections_ → скопіюй **External Database URL**.
2. У клоні репозиторію (без `apps/api/.env`): `npm ci`, потім
   `NODE_ENV=production DATABASE_URL='<External Database URL>' ADMIN_EMAIL='<email>' ADMIN_PASSWORD='<пароль>' ADMIN_NAME='<ім’я>' npm run db:seed`.
   Пароль той самий, що в кроці 1. Щоб він не лишився в історії терміналу, почни команду з пробілу (zsh/bash із `HIST_IGNORE_SPACE`).
3. Очікуваний результат — `Сід виконано: autohex`. Локальний пароль `admin-local-only` з `.env.example` сід у production відхиляє (D-411).

На платному плані те саме — Render → `autohex-api` → _Shell_: `npm run db:seed -w @autohex/api` (змінні `ADMIN_*` уже в Environment;
`tsx` і `prisma` є, бо збірка ставить devDependencies, D-601).
Сід ідемпотентний, але **повторний запуск повертає дані філій (адреса, телефон, графік) до значень із сиду** — запускай його лише для
першого адміністратора і зміни пароля.

**Змінити пароль адміністратора:** новий `ADMIN_PASSWORD` в Environment `autohex-api` → той самий сід із новим паролем; хеш оновиться,
усі сесії цього адміністратора закриються (D-401). Зміна `ADMIN_EMAIL` створює ще одного адміністратора, старий запис лишається з
роллю ADMIN — у v1 його прибирають вручну в БД (`DELETE FROM "User" WHERE email = '…'`; сесії видаляться каскадом).

**Крок 3. Сайт → Vercel.** vercel.com → _Add New_ → _Project_ → _Import_ репозиторій →
_Root Directory_: `apps/web` (кнопка _Edit_); Framework — Next.js. Install і Build **не перевизначай** — їх задає `apps/web/vercel.json`:
залежності ставляться в корені монорепо (`npm ci --include=dev`), спершу збирається `@autohex/contracts`, потім сайт.
_Environment Variables_ (середовище Production):

- `API_URL` = адреса API з кроку 1, без слеша в кінці (`https://autohex-api.onrender.com`). Обов’язкова: Next вшиває rewrite `/api/*`
  у збірку, тож без неї сайт ходитиме на `localhost` і не отримає даних;
- `NEXT_PUBLIC_SITE_URL` = адреса сайту (`https://autohex.vercel.app`);
- `NEXT_PUBLIC_MAP_TILE_URL` — не потрібна до M7.

_Deploy_. Після створення: _Settings_ → _Build and Deployment_ → _Node.js Version_ = 24.x (як у `.nvmrc`), а опцію
«Include files outside the root directory» лиши ввімкненою (за замовчуванням так). Сайт перезбирається сам після кожного коміту;
коміти, що змінили лише API, він пропускає (`ignoreCommand`).

**Крок 4. Звести адреси одна на одну.**

- Render → `autohex-api` → _Environment_ → `WEB_ORIGIN` = точна адреса сайту з Vercel (_Domains_ проєкту), `https://…`, без слеша → _Save_
  (Render перезапустить API). Інакше вхід в адмінку і будь-яка відправка форми отримають 403 «Запит прийшов не зі сторінки AutoHex…».
- Vercel → `API_URL` має дорівнювати адресі Render. Якщо її змінено — _Deployments_ → останній → _Redeploy_ (rewrite фіксується під час збірки).

**Крок 5. Перевірка.**

1. `https://<сайт>/api/health` → `{"status":"ok","db":"up"}` (запит пройшов через Vercel до Render і бази). Перший запит після простою
   може тривати до хвилини — див. «Обмеження».
2. Головна і `/services` показують послуги й філії (дані із сиду).
3. `https://<сайт>/admin/login` → вхід з `ADMIN_EMAIL`/`ADMIN_PASSWORD` → розділ «Заявки». Вихід повертає на сторінку входу.
4. У DevTools → Application → Cookies: `ah_session` з позначками `HttpOnly`, `Secure`, `SameSite=Lax` на домені сайту.

**Обмеження й рішення власника.**

- **Безкоштовний Render засинає** після ~15 хв без запитів; перший запит після цього чекає ~30–60 с (сайт на Vercel відкривається одразу,
  дані — зі скелетоном). Рішення власника (питання 11 кроку 1): поки Free, для продакшну — Starter: Render → `autohex-api` →
  _Settings_ → _Instance Type_ → Starter (і `plan: starter` у `render.yaml`, щоб Blueprint не повернув Free).
- **Безкоштовна база Render діє 30 днів**, потім Render її видаляє, якщо не перейти на платний план (D-603). Для живих заявок —
  `autohex-db` → _Upgrade_ (Basic) до кінця 30 днів; дані при цьому зберігаються.
- **Preview-деплої Vercel** (`autohex-git-<гілка>-….vercel.app`) мають інший origin, ніж `WEB_ORIGIN`, тому API відхиляє з них усі
  змінювальні запити — вхід в адмінку, запис, вихід — з 403 (D-403, D-605). Preview придатні лише для перегляду сторінок;
  форми й адмінку перевіряють на основній адресі. За замовчуванням preview отримує `API_URL` лише якщо змінну додано й для Preview —
  тоді він читає **продакшн**-API; без неї preview-збірка лишається без даних.

**Домен — пізніше.** Коли буде домен: Vercel → _Settings_ → _Domains_ → додати й прописати DNS-записи, які покаже Vercel →
оновити `WEB_ORIGIN` на Render і `NEXT_PUBLIC_SITE_URL` у Vercel (+ _Redeploy_) → підтвердити домен у Resend (`MAIL_FROM`) і додати
redirect URI в Google (M10). API лишається на `onrender.com`: браузер його не бачить (D-004).

**Перед запуском сайту:** юрист перевіряє `/privacy` (`apps/web/src/app/privacy/page.tsx`), після цього власник прибирає
примітку «Шаблон документа: потребує перевірки юристом» і оновлює дату редакції.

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
