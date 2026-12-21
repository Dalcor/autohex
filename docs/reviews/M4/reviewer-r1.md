# M4 «Вхід адміністратора» — рев’ю, коло 1

Модуль: M4 — НЕ ПРИЙНЯТО (1 важливе зауваження, решта — дрібниці)

Гілка `module/m4-admin-auth`, діф `autohex-step1...HEAD` (7 комітів, кожен з «Навіщо»).

## Перевірки

- `npm run check` — зелений (contracts 6, api 40, web 47, scripts 4).
- `npm run build` — зелений.
- E2E не запускав (на тих самих портах працює design-reviewer); e2e-тести прочитано.
- `git grep` секретів — нічого не знайдено. `any`, `@ts-ignore`, `eslint-disable`, `console.log` у діфі немає (є один `console.warn` у сіді, див. 6).
- Ручна перевірка обходу AdminGuard (тимчасовий тест, після запуску видалено): `/admin/ping`, `/Admin/ping`, `/ADMIN/PING`,
  `/admin/ping/` → 401; `//admin/ping`, `/admin%2Fping`, `/./admin/ping` → 404 (контролер не досягається);
  `GET|POST /__test__/customer-session` без testSupport → 404; `POST /auth/login` з `Origin: null` → 403.

## AC

- AC-M4-01 ✓ (тест: apps/api/src/auth/auth.test.ts:77, apps/web/src/components/admin/login-form.test.tsx:51, apps/web/e2e/flows/F-10.spec.ts:33 крок 2 — URL `/admin/bookings`, H1 «Заявки», cookie httpOnly/Lax)
- AC-M4-02 ✓ (тест: apps/api/src/auth/auth.test.ts:103 — однаковий 401 для чужого email і хибного пароля; login-form.test.tsx:32; F-10.spec.ts:43-50 — текст, пароль порожній і у фокусі, email лишився)
- AC-M4-03 ✓ (тест: apps/web/src/proxy.test.ts:11, apps/web/e2e/flows/F-10.spec.ts:82 — `?next=%2Fadmin%2Fbookings` і повернення після входу; :100 — open redirect закрито)
- AC-M4-04 ✓ (тест: apps/api/src/auth/auth.test.ts:123 — 401 `UNAUTHORIZED`, 403 для CUSTOMER, будь-який метод і глибина; apps/web/e2e/flows/F-15.spec.ts:14 — через rewrite `/api`)
- AC-M4-05 ✓ (тест: apps/api/src/auth/auth.test.ts:156 — 204, cookie очищено, сесію видалено, стара cookie → 401; F-10.spec.ts:72-79 — cookie зникла, «Назад» → вхід)
- AC-M4-06 ✓ (тест: apps/api/src/auth/auth.test.ts:170 — 11-та → 429 `RATE_LIMITED` з текстом спеки, ключ email+IP, ковзне вікно; F-10.spec.ts:118 — текст у формі)
- AC-M4-07 ✓ (тест: apps/api/src/auth/auth.test.ts:194, apps/api/src/auth/password.test.ts:5, apps/api/src/seed/admin.test.ts:20 — scrypt N=2^15, сіль 16 байт, SHA-256 токена; на in-memory Prisma, що прийнятно)

## Безпека — що перевірено і в порядку

- Паролі: scrypt з `node:crypto`, сіль 16 байт, N=2^15, r=8, p=1, `timingSafeEqual`, параметри в рядку хеша; зіпсований хеш → false (spec 0.5).
- Неіснуючий email / користувач без пароля — порівняння з фіктивним хешем: та сама відповідь і приблизно той самий час; email не розкривається.
- Сесія: 32 байти `randomBytes`, у БД лише SHA-256, cookie `ah_session` httpOnly + `SameSite=Lax` + `Secure` у production, `Max-Age` 7 днів,
  продовження при активності (раз на добу), прострочена видаляється; вхід видаляє попередню сесію браузера (немає session fixation);
  вихід ідемпотентний, видаляє сесію в БД і очищує cookie з тими самими атрибутами.
- Rate limit: 10/15 хв на email+IP, рахунок і запис синхронно в одному `canActivate` (гонки немає); email нормалізовано так само, як у `loginSchema`.
- AdminGuard як middleware на `admin` і `admin/*path` — без обходу регістром/слешем (див. перевірку вище).
- CSRF (D-403): перевірка `Origin`/`Sec-Fetch-Site` для всіх змінювальних методів до розбору тіла; з D-041 узгоджено (`resolveWebOrigin`);
  у production без `WEB_ORIGIN` усе закривається (fail-closed), а не відкривається. Разом із `SameSite=Lax` достатньо при одному origin (D-004).
- `POST /__test__/customer-session` і `x-test-now` — лише при `NODE_ENV=test` (`main.ts:8`, `app.module.ts:33`, `configure-app.ts:46`).
- `?next=` — лише шляхи `/admin…` цього сайту (`safeAdminNext`), перевіряється на сервері сторінки входу.

## Оцінка рішень

- **D-401 (зміна пароля через env + сід)** — відповідає спеці: «перший адміністратор створюється сидом з ADMIN_EMAIL/ADMIN_PASSWORD»,
  UI зміни/відновлення пароля у v1 немає; ротація хеша і закриття сесій при новому паролі — коректно. Але процедура для продакшну не описана,
  а локальний пароль з публічного репозиторію ніщо не заважає записати в прод-базу — див. зауваження 1.
- **D-408 (SESSION_SECRET не використовується)** — відповідає спеці: 0.5 вимагає випадковий токен + SHA-256 у БД, про підпис нічого немає;
  HMAC справді не додає захисту токену, що перевіряється за БД. Прийнятно; лишилися лише неузгоджені підписи змінної (зауваження 5).

## Зауваження (за пріоритетом)

1. [важливо] docs/setup.md:88-90 і apps/api/src/seed/admin.ts:37-42 — немає процедури створення першого адміністратора в продакшні,
   а захист від публічних локальних облікових даних тримається лише на `NODE_ENV=production` у середовищі, де запускають сід.
   Render-збірка запускає лише `db:deploy` (міграції), сід там не йде; у списку env для Render немає `ADMIN_EMAIL`/`ADMIN_PASSWORD`;
   у таблиці змінних (setup.md:78) — «після першого входу змінити», хоча змінити пароль у UI неможливо (D-401).
   Найочевидніший шлях власника — `npm run db:seed` локально з прод-`DATABASE_URL` — бере `apps/api/.env`, скопійований з `.env.example`
   (`ADMIN_EMAIL=admin@autohex.local`, `ADMIN_PASSWORD=admin-local-only`), і створює в проді адміністратора з паролем, що лежить у публічному репозиторії.
   → (а) setup.md, розділ «Деплой»: явний крок «Перший адміністратор» (напр. Render Shell або локально:
   `NODE_ENV=production DATABASE_URL=<prod> ADMIN_EMAIL=… ADMIN_PASSWORD=<сильний> npm run db:seed`), додати `ADMIN_*` у перелік env Render,
   прибрати «після першого входу змінити» → «зміна — новий ADMIN_PASSWORD + сід (D-401)»;
   (б) у `seedAdmin` відмовлятися (помилка, не тихе створення) від `LOCAL_ADMIN.password`, коли `NODE_ENV=production`
   або хост `DATABASE_URL` не localhost/127.0.0.1; тест у apps/api/src/seed/admin.test.ts. (CLAUDE.md «Жодних секретів…», D-401 «Локальний пароль не має потрапити в прод».)

2. [дрібниця] apps/api/src/auth/auth.controller.ts:21-28 — ліміт лише на email+IP (як у спеці), але кожна спроба з новим email коштує scrypt N=2^15
   (≈32 МБ і десятки мс CPU) на фіктивному хеші: з одного IP можна безліміту навантажувати API на безкоштовному Render.
   → Додати друге правило на IP (напр. 50 за 15 хв) з рішенням у decisions.md, або записати в ideas.md як ризик.

3. [дрібниця] apps/web/src/components/ui/password-field.tsx:38 — рядок класів поля скопійовано з `text-field.tsx:46` (різниця лише `pr-14 pl-4` замість `px-4`).
   → Винести спільний клас інпута в `field-parts` (як `FieldLabel`/`FieldMessage`), щоб зміна стилю полів не розходилась.

4. [дрібниця] apps/api/test/fake-prisma.ts:9-23, apps/api/src/seed/admin.ts:14-28 — типи `User`/`Session` описано вручну
   (code-rules: «Типи з Prisma — не дублювати вручну»). → `Pick<User, …>` / `Session` з `../src/generated/prisma/client`.

5. [дрібниця] apps/api/.env.example:7 — коментар «Сесії адміністратора/клієнта» для `SESSION_SECRET` суперечить D-408 (сесії його не використовують);
   setup.md:77 каже «підпис службових токенів». → Узгодити коментар з D-408.

6. [дрібниця] apps/api/src/seed/admin.ts:52 — `console.warn`; для CLI-сиду прийнятно, але для однаковості — `Logger` з `@nestjs/common`
   (або залишити з коментарем, чому консоль).

7. [дрібниця] D-401 — зміна `ADMIN_EMAIL` створює другого адміністратора, а старого не прибирає й не позбавляє ролі; вилучити скомпрометований
   обліковий запис можна лише вручну в БД. → Одне речення в D-401/setup.md про це обмеження v1.

8. [дрібниця] apps/api/src/common/same-origin.ts:18 — `WEB_ORIGIN` — один origin; preview-деплої Vercel (інші домени) отримають 403 на вхід.
   → Згадати в setup.md (D-403 уже має «кілька origin через кому» як альтернативу).
