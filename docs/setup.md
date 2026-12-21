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
npm run db:migrate -w @autohex/api   # після появи моделей (M1+)
npm run db:seed -w @autohex/api
npm run dev                     # web :3000, api :4000
```

Перевірки: `npm run check` (typecheck + lint + тести), `npm run build`, `npm run e2e`.
Усі зовнішні сервіси за замовчуванням — **mock**: проєкт повністю працює без жодного ключа.

## Ключі зовнішніх сервісів

Щоб увімкнути реальний сервіс — постав `*_PROVIDER=real` і заповни ключі. Без ключів при `real` API не стартує з явним повідомленням.

| Змінна                                                            | Де                  | Для чого                          | Де отримати                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------- | ------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                    | api                 | PostgreSQL                        | Локально — docker compose. Прод: Render → New → PostgreSQL → _Internal Database URL_ (або Neon)                                                                                                                                                                                                      |
| `SESSION_SECRET`                                                  | api                 | підпис службових токенів          | `openssl rand -base64 48`                                                                                                                                                                                                                                                                            |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                                   | api (лише для сиду) | перший адміністратор              | придумати; після першого входу змінити                                                                                                                                                                                                                                                               |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | api                 | вхід через Google (M10)           | console.cloud.google.com → APIs & Services → OAuth consent screen (External, scopes `openid email profile`) → Credentials → Create OAuth client ID → _Web application_. Authorized redirect URI: `https://<домен-сайту>/api/auth/google/callback` і `http://localhost:3000/api/auth/google/callback` |
| `RESEND_API_KEY`, `MAIL_FROM`                                     | api                 | листи (M6, M10)                   | resend.com → Domains → додати домен і DNS-записи (SPF, DKIM) → API Keys → _Sending access_                                                                                                                                                                                                           |
| `TURBOSMS_TOKEN`, `TURBOSMS_SENDER`                               | api                 | SMS (M11)                         | turbosms.ua → кабінет → _Розробникам_ → API-токен; альфа-ім’я `AutoHex` реєструється окремо (кілька днів)                                                                                                                                                                                            |
| `NEXT_PUBLIC_MAP_TILE_URL`                                        | web                 | тайли карти (M7)                  | Прод: maptiler.com → Account → API keys → URL `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=…` (ключ публічний за природою — обмеж за доменом у кабінеті MapTiler)                                                                                                                   |
| `API_URL`                                                         | web (server)        | куди Next.js проксіює `/api/*`    | URL сервісу на Render, напр. `https://autohex-api.onrender.com`                                                                                                                                                                                                                                      |
| `NEXT_PUBLIC_SITE_URL`                                            | web                 | канонічні URL, посилання в листах | домен Vercel або власний                                                                                                                                                                                                                                                                             |

## Деплой (робить власник, агенти лише готують конфіги)

**API → Render.** New → Web Service → репозиторій, Root Directory: порожньо (монорепо),
Build: `npm ci && npm run build -w @autohex/contracts && npm run build -w @autohex/api && npm run db:deploy -w @autohex/api`,
Start: `npm run start -w @autohex/api`, Health Check Path: `/health`, Node 24. Env — з таблиці вище (`*_PROVIDER`, `DATABASE_URL`, `SESSION_SECRET`, `WEB_ORIGIN`).
Безкоштовний план Render «засинає» — перший запит після простою ~30–50 с (див. питання власнику).

**Web → Vercel.** Import Project → Root Directory `apps/web`, Framework Next.js, Install Command `cd ../.. && npm ci`,
Build Command `cd ../.. && npm run build -w @autohex/contracts && npm run build -w @autohex/web`. Env: `API_URL`, `NEXT_PUBLIC_*`.

**GitHub.** Захист гілки `master`: обов’язковий зелений CI, PR-рев’ю. Агенти не пушать у `master`.
