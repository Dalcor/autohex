# M4 «Вхід адміністратора» — звіт білдера

Гілка `module/m4-admin-auth` (worktree `autohex-m4`). Статус для оркестратора: **готово до рев’ю** (progress.md не редагував, D-029).

## Перевірки

- `npm run check` — зелений: contracts 6, api 43, web 47, scripts 4 тести (після кола 2).
- `npm run build` — зелений; `/admin`, `/admin/login`, `/admin/bookings` — динамічні, `ƒ Proxy (Middleware)` зібрано.
- `npm run e2e` (`WEB_PORT=3104 API_PORT=4104 TEST_DATABASE_URL=…/autohex_m4_test`) — **104 пройдено, 8 пропущено**
  (6 — тести M0 лише для однієї ширини, 2 — F-15 на desktop: перевірка API без браузера йде один раз).
- `prettier --check .` — зелений.

## Що зроблено

**Контракти** (`packages/contracts/src/auth.ts`): `loginSchema` (email trim + нижній регістр, людські тексти), `authUserSchema`,
`authResponseSchema`, `authMessages`, `SESSION_COOKIE = 'ah_session'`, `SESSION_TTL_DAYS = 7`.

**БД**: enum `UserRole`, `User`, `Session` — точно за спекою (+ індекс `Session.userId`); міграція
`apps/api/prisma/migrations/20261221190000_m4_auth`. Зв’язку з `Branch` немає (D-400).

**API** (`apps/api/src/auth/`):

- `password.ts` — scrypt (сіль 16 байт, N=2^15, r=8, p=1, ключ 64), формат `scrypt$N$r$p$сіль$хеш`, `timingSafeEqual`;
  для неіснуючого email — порівняння з фіктивним хешем (однаковий час відповіді).
- `session-cookie.ts` — токен 32 байти base64url, у БД SHA-256; cookie `ah_session` httpOnly, `SameSite=Lax`, `Secure` у production, 7 днів.
- `auth.service.ts` / `auth.controller.ts` — `POST /auth/login` (200 `{ user }` + cookie; 401 «Невірний email або пароль» однаково
  для чужого email і хибного пароля; попередня сесія браузера видаляється), `POST /auth/logout` (204, сесію видалено, cookie очищено),
  `GET /auth/me` (`{ user }` або 401; продовження сесії не частіше раз на добу; недійсна cookie очищується) — D-406.
- Ліміт входу — `RateLimitGuard` з M0: правило `auth-login` 10 за 15 хв на email+IP; успішний вхід обнуляє лічильник
  (новий `RateLimitStore.forget`) — D-405.
- `admin-guard.ts` — `AdminAuthMiddleware` на `admin` і `admin/*path`: без сесії 401, роль не ADMIN 403; `@CurrentAdmin()` для контролерів M5 — D-402.
- `common/same-origin.ts` — змінювальні запити з чужим `Origin`/`Sec-Fetch-Site: cross-site` → 403; дозволений origin — `resolveWebOrigin`
  (WEB_PORT перемагає WEB_ORIGIN, D-041) — D-403. Перевірено і через rewrite Next (F-15): `Origin` доходить до API без змін.
- Сід: `src/seed/admin.ts` — адміністратор з `ADMIN_EMAIL`/`ADMIN_PASSWORD`/`ADMIN_NAME`, поза production — локальні значення,
  у production без змінних — нікого; ідемпотентний — D-401.
- `POST /__test__/customer-session` (лише NODE_ENV=test) — сесія CUSTOMER для перевірки 403 до M10 — D-409.
- `test/fake-prisma.ts` — in-memory `user`/`session` для юніт-тестів без БД; `makeApp` приймає будь-який об’єкт як PrismaService.

**Web** (`apps/web`):

- `src/proxy.ts` (Next 16: колишній middleware) — `/admin` і `/admin/*` без cookie → `/admin/login?next=…`; `Cache-Control: no-store`.
- `src/lib/admin-auth.ts` — `safeAdminNext` (лише шляхи адмінки цього сайту, без `//`, `\`, чужих origin і самої сторінки входу), `adminLoginUrl`.
- `components/ui/password-field.tsx` — нове поле дизайн-системи: кнопка «Показати пароль»/«Сховати пароль» 48×48 (`aria-pressed`), показано на `/design-system`.
- `/admin/login` — темна смуга адмінки (лого, «Адмінка», «На сайт»), H1 «Вхід в адмінку», картка з Email і Паролем, «Увійти» (lg, на всю ширину),
  підказка «Немає доступу або забули пароль — зверніться до власника мережі AutoHex.» Форма: RHF + `zodResolver(loginSchema)`, помилки під полями
  з фокусом на першому, помилка відправки над кнопкою (D-407), хибний пароль → пароль очищено і у фокусі, «Входимо…» з `aria-busy`,
  активна після гідратації, `method="post"` (D-410).
- `app/admin/(panel)/` — `AdminShell`: темна шапка (лого, «Адмінка», розділ «Заявки» з жовтою смугою активного, ім’я, «Вийти»);
  на 360 px розділи й ім’я — другим рядком. Стани: скелетон (заголовок + блок, місце під рядок розділів у шапці), 401 → вхід з `next`,
  збій `/auth/me` → `InlineError` з повтором, роль не ADMIN → пояснення і «Вийти», помилка виходу → інлайн над вмістом.
  «Вийти» → повне перезавантаження на `/admin/login`; сторінку з bfcache оболонка перезавантажує (AC-M4-05).
- `/admin` → `/admin/bookings`; `/admin/bookings` — заглушка розділу (заголовок і одне речення), її замінює M5 (D-404).
- Вкладка: «Вхід · AutoHex Адмінка», «Заявки · AutoHex Адмінка»; адмінка `noindex`.

**E2E**: фікстура `adminPage` робоча (`loginAsAdmin`: `POST /api/auth/login` з `x-test-now = TEST_NOW`, cookie в контексті), експорт `ADMIN`;
`e2e/flows/F-10.spec.ts`, `F-15.spec.ts`, `M4-admin-shell.spec.ts`.

## Критерії приймання → тести

| AC       | Юніт / API                                                                                                         | E2E (mobile 360 і desktop 1440)                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| AC-M4-01 | `apps/api/src/auth/auth.test.ts:77`, `apps/web/src/components/admin/login-form.test.tsx:51`                        | `apps/web/e2e/flows/F-10.spec.ts:33` (крок 2)                         |
| AC-M4-02 | `apps/api/src/auth/auth.test.ts:103`, `apps/web/src/components/admin/login-form.test.tsx:32`                       | `apps/web/e2e/flows/F-10.spec.ts:33` (крок 1)                         |
| AC-M4-03 | `apps/web/src/proxy.test.ts:11`, `apps/web/src/lib/admin-auth.test.ts:32`                                          | `apps/web/e2e/flows/F-10.spec.ts:88`, `:106`                          |
| AC-M4-04 | `apps/api/src/auth/auth.test.ts:123`                                                                               | `apps/web/e2e/flows/F-15.spec.ts:14`                                  |
| AC-M4-05 | `apps/api/src/auth/auth.test.ts:156`, `apps/web/src/proxy.test.ts:29`                                              | `apps/web/e2e/flows/F-10.spec.ts:33` (крок 3: cookie зникла, «Назад») |
| AC-M4-06 | `apps/api/src/auth/auth.test.ts:170`, `:187`; `apps/web/src/components/admin/login-form.test.tsx:85`               | `apps/web/e2e/flows/F-10.spec.ts:124`                                 |
| AC-M4-07 | `apps/api/src/auth/auth.test.ts:207`, `apps/api/src/auth/password.test.ts:5`, `apps/api/src/seed/admin.test.ts:20` | — (перевірка вмісту БД — у юніт-тестах)                               |

Додатково: CSRF/Origin — `auth.test.ts:260`, `F-15.spec.ts:43`; продовження/прострочення сесії — `auth.test.ts:223`; недійсна cookie —
`auth.test.ts:148`, `M4-admin-shell.spec.ts:67`; стани оболонки — `M4-admin-shell.spec.ts:31` (скелетон, помилка, повтор), `:80` (не ADMIN),
`:103` (вихід без мережі); форма — `F-10.spec.ts:141` (порожня форма, «Показати пароль» 48×48), `:170` («Входимо…», без мережі, повтор).

AC-M4-07 у юніт-тестах перевіряється на in-memory Prisma (те, що сервіс записує в `User`/`Session`), бо `npm run check` у CI іде без міграцій;
e2e на справжній базі опосередковано підтверджує те саме: вхід знаходить сесію лише за SHA-256 токена.

## Скріншоти (`docs/screenshots/M4/`, кожен — `-mobile` і `-desktop`)

`F-10-login`, `F-10-admin-login-error`, `F-10-login-validation`, `F-10-login-password-visible`, `F-10-login-submitting`, `F-10-login-offline`,
`F-10-login-rate-limited`, `F-10-admin-bookings` (успіх), `M4-admin-loading`, `M4-admin-error`, `M4-admin-not-admin`, `M4-admin-logout-error`.
Порожнього стану в M4 немає: на екрані входу й в оболонці немає списків (порожній стан списку заявок — M5).
Оновлено `docs/screenshots/M0/design-system-*` — на вітрині з’явився `PasswordField`.

## Рішення

D-400…D-410 у `docs/decisions.md`; `docs/setup.md` — `ADMIN_NAME`, фікстури `adminPage`/`loginAsAdmin`, `/__test__/customer-session`;
`apps/api/.env.example` — `ADMIN_NAME`.

## Для оркестратора: злиття з M1/M2 і M5

- **Схема**: у `schema.prisma` M4 додав лише блок «M4. Вхід адміністратора» в кінці файлу; при конфлікті з M1/M2 — залишити всі блоки моделей.
  Зв’язку `User` ↔ `Branch` немає й не потрібно (D-007, D-400). Міграції — окремі теки; `migration_lock.toml` однаковий у всіх.
  Якщо мітка часу міграції M4 виявиться раніше за M1/M2 — це нормально: таблиці незалежні.
- **Сід**: `src/seed/seed.ts` викликає `seedAdmin(prisma)`; M1/M2 додають свої виклики поруч (порядок не важливий).
- **test-support.test.ts**: фейковий Prisma там тепер має `user.findUnique/create` (сід створює адміністратора); якщо M1/M2 додають свої
  моделі в сід, їм треба доповнити цей фейк так само.
- **M5**: сторінки адмінки — в `apps/web/src/app/admin/(panel)/…` (оболонка й перевірка сесії вже є); `bookings/page.tsx` замінити.
  API — контролери під `admin/…` захищені автоматично; адміністратор запиту — `@CurrentAdmin()` з `apps/api/src/auth/admin-guard.ts`.
  E2E — фікстура `adminPage` + `adminPage.goto('/admin/bookings')`. З фільтрами стежити, щоб таб «Заявки» на десктопі і H1 не дублювали одне одного (design-r2, 3).

## Свідомо не зроблено

- Зміна пароля і відновлення доступу через UI — у спеці v1 немає; пароль змінюється через `ADMIN_PASSWORD` + сід (D-401).
- Перенаправлення вже увійденого адміністратора зі сторінки входу — не вимагається; proxy цього не робить, щоб недійсна cookie не дала циклу переходів.
- `SESSION_SECRET` не використовується (D-408).

## Коло 2 (зауваження reviewer-r1 і design-r1)

Перевірки після правок: `npm run check` (contracts 6, api 43, web 47, scripts 4), `npm run build`, `prettier --check .` — зелені;
`npm run e2e` (3104/4104, `autohex_m4_test`) — 104 пройдено, 8 пропущено. Скріншоти `docs/screenshots/M4/` перезняті.

**Reviewer**

1. [важливо] Сід відмовляє (`UnsafeAdminSeedError` з поясненням і посиланням на setup.md), коли пароль — локальний `admin-local-only`,
   а `NODE_ENV=production` або хост `DATABASE_URL` не localhost/127.0.0.1/::1; без `ADMIN_*` у нелокальній базі локальні значення
   не підставляються — `apps/api/src/seed/admin.ts`, тести `apps/api/src/seed/admin.test.ts:47`, `:80` (D-411).
   `docs/setup.md`, «Деплой»: крок «Перший адміністратор» (Render Shell або локально з `NODE_ENV=production`), `ADMIN_*` у переліку env
   Render; у таблиці змінних замість «після першого входу змінити» — зміна через `ADMIN_PASSWORD` + сід.
2. Ліміт на IP: 50 спроб за 15 хв, успішний вхід повертає свою спробу (`RateLimitStore.refund`) — `auth.controller.ts`,
   тест `apps/api/src/auth/auth.test.ts:194` (D-412).
3. Класи поля — `inputClass` у `components/ui/field-parts.tsx`, ним користуються `TextField` і `PasswordField`.
4. `test/fake-prisma.ts` і `AdminSeedDb` беруть `User`/`Session` зі згенерованого Prisma-клієнта.
5. Коментар `SESSION_SECRET` в `apps/api/.env.example` узгоджено з D-408.
6. `console.warn` у сіді → `Logger` з `@nestjs/common`.
7. setup.md: зміна `ADMIN_EMAIL` створює ще одного адміністратора, старий прибирають вручну (SQL наведено).
8. Origin для preview-деплоїв Vercel не змінював; обмеження описане в setup.md («Обмеження входу в адмінку»).

**Design**

1. [важливо] Стан «немає доступу»: «Цей обліковий запис не має доступу до адмінки. Увійдіть обліковим записом адміністратора.»,
   кнопка `secondary` «Увійти іншим записом» (вихід → `/admin/login`) і посилання «На сайт» у блоці; ім’я запису видно на 360 px
   (рядок «Увійшли як …») — `M4-admin-shell.spec.ts:80`, скріншот `M4-admin-not-admin-*`.
2. Поле з помилкою лишається червоним і у фокусі, фокус — кільце `:focus-visible` (D-413), `password-field.test.tsx`, скріншот `F-10-login-validation-*`.
3. Блоки помилок в оболонці обмежені `max-w-2xl`; помилка виходу має «Спробувати ще раз» («Виходимо…») — `M4-admin-shell.spec.ts:103`.
4. Збій `/auth/me`: текст «Не вдалося перевірити вхід. Спробуйте ще раз.», у шапці — «На сайт» — `M4-admin-shell.spec.ts:31`.
5. Мобільна шапка: рядок табів лише від двох розділів, тож «Заявки» більше не стоїть двічі; другим рядком — «Увійшли як …» (D-414),
   перевірка в `F-10.spec.ts:33` (mobile: таба в шапці немає, ім’я є).
6. Таб: `border-y-4 border-t-transparent` — текст на одній лінії з лого.
7. Не зроблено: текст ліміту задано в spec.md 0.5 і AC-M4-06, при ковзному вікні точного часу очікування немає (D-415).
8. Помилка форми входу — `InlineError` (додано проп `actions` і `retryingText`), ручну верстку прибрано.

Нові рішення: D-411…D-415.

## Коло 3 (e2e-r1 і design-r2)

Перевірки: `F-10-e2e.spec.ts` — 18 пройдено; увесь `npm run e2e` (3104/4104, `autohex_m4_test`) — 122 пройдено, 8 пропущено;
`npm run check` (contracts 6, api 43, web 47, scripts 4) і `npm run build` — зелені. Скріншоти M4 перезняті.

1. [блокер e2e] axe `label-content-name-mismatch` на лого шапки адмінки: `aria-label` прибрано, між «AutoHex» і «Адмінка» —
   справжній пробіл у DOM; доступне ім’я посилання — видимий текст «AutoHex Адмінка» (`apps/web/src/components/admin/admin-bar.tsx`).
   Перевірка — axe у `F-10-e2e.spec.ts` і `getByRole('link', { name: 'AutoHex Адмінка', exact: true })` у `M4-admin-shell.spec.ts`.
   Публічний сайт: `aria-label="AutoHex — на головну"` у `site-header.tsx` починається з видимого «AutoHex» — порушення немає (F-08 axe чистий).
2. [design-r2, 1] «Увійти іншим записом» і «На сайт» у стані «немає доступу» — `w-full sm:w-auto`: на 360 на всю ширину блоку, як повтор.
3. [design-r2, 2] Стан виходу окремий для кожної кнопки: «Виходимо…» лише на натиснутій («Вийти», «Увійти іншим записом», повтор у помилці),
   інші на час запиту неактивні — `admin-shell.tsx`, тест `apps/web/e2e/flows/M4-admin-shell.spec.ts:101`.
4. [design-r2, 3] Таб на десктопі при одному розділі лишено свідомо (D-414); примітка для M5 — у розділі «Для оркестратора».

## Коло 4 (e2e-r2) і злиття з autohex-step1

1. Повтор виходу після збою: помилку більше не скидаємо до відповіді сервера — блок лишається, його кнопка «Виходимо…» (`aria-busy`),
   зникає лише разом зі сторінкою після успіху; поки вихід іде з іншої кнопки, повтор неактивний (`InlineError.retryDisabled`);
   після нового збою фокус повертається на «Спробувати ще раз» — `admin-shell.tsx`, тест `apps/web/e2e/flows/M4-admin-shell.spec.ts:131`
   і `F-10-e2e.spec.ts` (e2e-тестера).
2. Злиття `autohex-step1` (M1, M2) у `module/m4-admin-auth`: `schema.prisma` — моделі M2, M1 і M4; `app.module.ts` — Services, Branches, Auth;
   сід — філії, послуги, адміністратор; `contracts/index.ts` — усі експорти; `InlineError` — `tone` (M2) разом з `actions`, `retryDisabled`,
   `retryingText` (M4); `decisions.md` — D-001…D-043, D-100…D-110, D-200…D-210, D-400…D-415 за номером, без дублів, prettier;
   F-08 і шапка злилися без конфлікту. `auth.test.ts` тепер сідить адміністратора напряму (`seedAdmin`), бо `/__test__/reset` сідить і філії
   з послугами, яких in-memory Prisma не має. Скріншоти `design-system-*` (M0) перезняті після злиття.
3. Перевірки після злиття: `npm run check` (contracts 8, api 64, web 63, scripts 4), `npm run build`, `db:reset:test` (3 міграції + сід),
   `prettier --check .` — зелені; `npm run e2e` (3104/4104, `autohex_m4_test`) — 251 пройдено, 11 пропущено.
