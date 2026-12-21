# Деплой — рев'ю, коло 1

Гілка `module/deploy-config` (`git diff autohex-step1...HEAD`: render.yaml, apps/web/vercel.json, docs/setup.md, D-600…D-606,
scripts/lib/deploy-config.test.ts). Ніде не логінився, нічого не деплоїв.

**Вердикт: НЕ ПРИЙНЯТО** (0 блокерів, 4 важливі, 6 дрібних).

Перевірки: `npm run check` — зелений (у т.ч. 7 нових тестів deploy-config), `npm run build` — зелений. `git grep` секретів у змінених
файлах — порожньо. Робоче дерево чисте.

Що добре: монорепо зібрано правильно (`npm ci --include=dev` попри `NODE_ENV=production`, contracts → api з `prisma generate` у
`build` → `prisma migrate deploy`; на Vercel install/build з кореня, contracts перед web); секрети — `sync: false` / `generateValue` /
`fromDatabase`; `NODE_ENV=production`; старт без npm; `allowScripts` у кореневому package.json покриває prisma/engines для npm 11;
перший адміністратор узгоджений з D-401/D-411; preview-обмеження (D-605) чесно описане.

## Зауваження

1. **[важливо] render.yaml:58-65 — `AUTH_GOOGLE_PROVIDER=mock` і `SMS_PROVIDER=mock` у production для коду, якого немає.**
   `git grep` по `apps/` і `packages/`: жодна з `*_PROVIDER` (і `MAIL_PROVIDER` теж) кодом не читається — лише `.env.example`.
   За spec (AC-M10-01) mock-Google впускає будь-кого як `test.client@example.com`; з цим рядком M10 після злиття автоматично
   ввімкне це в production, і ніхто не помітить (білдер сам виніс це в «ризики»). → Прибрати `AUTH_GOOGLE_PROVIDER` і
   `SMS_PROVIDER` з render.yaml (і з тексту «уже задано в render.yaml», setup.md:137-138); модуль, що додає адаптер, додає й змінну
   (`real` + ключі `sync: false`). Окремо в decisions: mock-адаптер входу в `NODE_ENV=production` має відмовляти на старті.
   Тест deploy-config варто розширити: кожен `*_PROVIDER` з render.yaml читається в `apps/api/src`.

2. **[важливо] render.yaml:60-61, setup.md:94 — пошта M6 у production за замовчуванням `mock`, тобто заявки мовчки без листів.**
   Філія дізнається про заявку саме з листа (spec M6); `MockMailSender` у production — тихий збій головного сценарію. Рядок у таблиці
   «Ключі» — опис, а не рішення: у D-604 воно сформульоване як «ключів ще немає», а не «запуск без сповіщень». → Або прибрати
   `MAIL_PROVIDER` з render.yaml зараз, а M6 додає `MAIL_PROVIDER=real`, `RESEND_API_KEY`/`MAIL_FROM` з `sync: false` (тоді
   AC-M6-04 сам не дасть стартувати без ключа); або записати явне рішення власника «v1 у production без листів до підключення Resend»
   (питання власнику). У «Крок 5. Перевірка» додати пункт про тестову заявку і лист, коли M6 злито.
   Також setup.md:83-85 у теперішньому часі стверджує «кожен сервіс підключено через адаптер… без ключів при `real` API не стартує»
   — зараз цього коду немає (AC-M6-04 ще не збудовано) → «після M6/M10/M11».

3. **[важливо] render.yaml:47-48 (`TRUST_PROXY_HOPS=2`) — rate limit обходиться прямим запитом на `*.onrender.com`.**
   API публічно доступний напряму. Запит `curl https://autohex-api.onrender.com/auth/login -H 'X-Forwarded-For: <випадкова IP>'`
   (без `Origin` — CSRF-перевірка D-403 його пропускає) дає ланцюг `<підробка>, <IP атакувальника>`; при 2 довірених хопах
   `req.ip` = підроблена адреса, тож ліміти входу (D-405/D-412) і запису (5/год з IP) не діють. Через Vercel усе правильно (Vercel
   перезаписує XFF). → Рішення в decisions: напр. Next proxy (`src/proxy.ts`) додає до `/api/*` заголовок зі спільним секретом
   (`sync: false` на обох платформах), а API довіряє XFF лише з ним (інакше hops=1, тобто IP з Render); або явно прийняти ризик.
   Це не регрес конфігу, але саме деплой робить D-035 вразливим, тож вирішити до запуску.

4. **[важливо] setup.md:145, 154, 193-197; D-602, D-603 — твердження про Render Free подані як факт, без позначки «перевірити».**
   «немає Shell», «`preDeployCommand` недоступний», «засинає після ~15 хв», «база діє 30 днів, потім видаляється», «Upgrade зберігає дані»
   — білдер у звіті визнає, що взяв це з документації без перевірки. Тарифи Render змінюються. → Позначити блоком
   «Умови Render Free на 2026-12: перевір на render.com/pricing перед стартом» і в D-602/D-603 додати «за документацією, не перевірено».
   Окремо: обмеження «одна безкоштовна база на workspace» (якщо вона вже зайнята, Blueprint впаде) — додати до того ж блоку.

5. **[дрібниця] setup.md:148-150 — сід через External Database URL, ймовірно, без TLS.** Сід і API підключаються через
   `@prisma/adapter-pg` (node-postgres, apps/api/prisma/seed.ts:8), який без `sslmode` у рядку не вмикає TLS, а зовнішні підключення
   Render вимагають TLS (перевірити). → У кроці 2 дописати `?sslmode=require` до URL (або пояснити, що робити при помилці SSL).

6. **[дрібниця] render.yaml:52-56 — `ADMIN_*` (з паролем у відкритому вигляді) зберігаються в Environment API, хоча на Free їх ніщо
   не читає** (сід іде з комп'ютера власника, API цих змінних не використовує). → Або не просити `ADMIN_PASSWORD` у Blueprint (лише
   менеджер паролів + команда сиду), або пояснити, що вони потрібні тільки для Shell на платному плані. Відповідно setup.md:159
   («новий ADMIN_PASSWORD в Environment → сід») на Free вводить в оману — Environment там нічого не змінює.

7. **[дрібниця] setup.md:120-210 — немає застереження з D-041/D-403: не задавати `API_PORT`/`WEB_PORT` на Render і Vercel** (вони
   мають пріоритет над `PORT`/`API_URL`/`WEB_ORIGIN`). → Один рядок у кроці 1 і 3.

8. **[дрібниця] apps/web/vercel.json:6, render.yaml:27-33 — фільтри збірки не враховують `tsconfig.base.json` і `.nvmrc`** у корені;
   зміна базового tsconfig не перезбере ні сайт, ні API. → Додати в обидва списки.

9. **[дрібниця] setup.md:117, 170 — `NEXT_PUBLIC_SITE_URL` просять задати, але код її ще не читає** (`git grep` у apps/web/src порожній).
   → Позначити «знадобиться з модуля …» або прибрати до появи.

10. **[дрібниця] apps/web/src/lib/api-url.ts:9 — без `API_URL` production-збірка на Vercel тихо вшиває `localhost:4000`.** Setup
    (168-169) попереджає, але краще, щоб збірка падала при `VERCEL_ENV=production` без `API_URL` (окрема задача, не цієї гілки).
