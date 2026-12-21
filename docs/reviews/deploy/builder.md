# Деплой — звіт білдера

Гілка `module/deploy-config`. Нічого не задеплоєно і не створено у Vercel/Render/GitHub — лише конфіги й інструкції.

## Що зроблено

- `render.yaml` — Blueprint: `autohex-api` (Node 24, Frankfurt, Free, `/health`, деплой після зеленого CI, `buildFilter`)
  і `autohex-db` (PostgreSQL 17, Free). Build: `npm ci --include=dev` → contracts → api → `prisma migrate deploy`;
  start: `node apps/api/dist/main.js`. Змінні: `NODE_ENV=production`, `DATABASE_URL` з бази, `SESSION_SECRET` (generateValue),
  `WEB_ORIGIN` і `ADMIN_EMAIL/PASSWORD/NAME` (`sync: false`), `TRUST_PROXY_HOPS=2`, `MAIL/SMS/AUTH_GOOGLE_PROVIDER=mock`.
- `apps/web/vercel.json` — install/build з кореня монорепо (`npm ci --include=dev`, contracts → web), `ignoreCommand` пропускає
  коміти лише з API.
- `scripts/lib/deploy-config.test.ts` — 7 тестів у `npm run test` (і в CI): команди посилаються на існуючі скрипти, `/health` існує,
  секрети без значень, кожна змінна є в `apps/api/.env.example`, vercel.json збирає contracts перед web. CI-воркфлоу не змінено.
- `docs/setup.md` — розділи «Ключі зовнішніх сервісів» (що потрібно для v1: лише Resend; що працює на mock; як отримати ключ Resend;
  виправлено зсунуті колонки `API_URL`/`WEB_ORIGIN`) і «Деплой» (5 кроків, обмеження, домен пізніше).
- `docs/decisions.md` — D-600…D-606.

## Перевірено локально

З `NODE_ENV=production` і базою `autohex_deploy`:

- `npm ci --include=dev && npm run build -w @autohex/contracts && npm run build -w @autohex/api && npm run db:deploy -w @autohex/api` —
  успішно, усі міграції застосовано.
- Сід: без `ADMIN_*` — попередження, адміністратора немає (філії 3, послуги 20 створено); з `admin-local-only` — відмова (D-411);
  з власним паролем — адміністратор з роллю ADMIN.
- `node apps/api/dist/main.js` (PORT, WEB_ORIGIN, TRUST_PROXY_HOPS=2): `/health` → `{"status":"ok","db":"up"}`; `/__test__/reset` → 404;
  вхід з `Origin` = WEB_ORIGIN → 200 і cookie `HttpOnly; Secure; SameSite=Lax`; з preview-origin → 403 людським текстом.
- `API_URL=https://autohex-api.onrender.com/ npm run build -w @autohex/web` — rewrite у `routes-manifest.json` веде на Render (слеш обрізано).
- `npm run check`, `npm run build`, `npm run format:check` — зелені.

## Свідомо не зроблено

- Ключі сервісів (`RESEND_API_KEY`, `TURBOSMS_*`, `GOOGLE_*`) не внесені в `render.yaml` — додаються разом з `real` (D-604).
- Кілька origin у `WEB_ORIGIN` для preview — це зміна коду D-403; preview описано як «лише перегляд» (D-605).
- Справжній деплой не перевіряли (заборонено): поведінка `preDeployCommand`/Shell на Free, термін бази 30 днів і ключі Blueprint
  (`autoDeployTrigger`, `buildFilter`) — за документацією Render; при першому Apply власник побачить помилку схеми одразу.

## Ризики для наступних модулів

- **M10:** у `render.yaml` `AUTH_GOOGLE_PROVIDER=mock`. Білдер M10 має переконатися, що mock-вхід через Google недоступний
  у `NODE_ENV=production` (інакше будь-хто увійде), або змінити значення в `render.yaml`.
- **M6:** mock-пошта в production не надсилає листи; повідомлення у setup.md відповідає назвам змінних з `.env.example`.
- Повторний сід перезаписує філії (`upsert … update: data`) — у setup.md попереджено; якщо M9 додасть редагування філій, сід варто
  зробити `update: {}` для філій.

## Коло 2 (зауваження reviewer-r1 і рішення координатора)

| №   | Зауваження                  | Що зроблено                                                                                                                                               |
| --- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | mock-провайдери для M10/M11 | `AUTH_GOOGLE_PROVIDER`, `SMS_PROVIDER` прибрано з `render.yaml`; тест забороняє `value: mock` і інші `*_PROVIDER` (D-604)                                 |
| 2   | пошта mock у production     | `MAIL_PROVIDER=real`, `RESEND_API_KEY` і `MAIL_FROM` — `sync: false`; setup.md описує M6 як вимогу «після M6»; крок перевірки листа (D-607)               |
| 3   | обхід лімітів через XFF     | ризик прийнято, варіанти на потім — D-608 і setup.md «Обмеження»                                                                                          |
| 4   | неперевірені умови тарифів  | блок «Перевірити перед деплоєм» у setup.md; позначки в D-602, D-603 і коментарях `render.yaml`                                                            |
| 5   | TLS для сиду                | `?sslmode=require` у кроці 2                                                                                                                              |
| 6   | `ADMIN_*` в Environment     | прибрано; сід і зміна пароля — лише з комп’ютера власника                                                                                                 |
| 7   | `API_PORT`/`WEB_PORT`       | окреме застереження в setup.md і коментар у `render.yaml`                                                                                                 |
| 8   | фільтри збірки              | `tsconfig.base.json` і `.nvmrc` у `buildFilter` і `ignoreCommand`; тести                                                                                  |
| 9   | `NEXT_PUBLIC_SITE_URL`      | позначено «код поки не читає — не задавати»                                                                                                               |
| 10  | збірка без `API_URL`        | `resolveApiUrl` кидає помилку при `VERCEL_ENV=production` (D-609), `apps/web/src/lib/api-url.test.ts`; `VERCEL_ENV=production next build` падає з текстом |

`npm run check`, `npm run build`, `npm run format:check` — зелені.
