# M4 «Вхід адміністратора» — рев’ю, коло 2

Модуль: M4 — ПРИЙНЯТО (лишилися тільки дрібниці)

Перевірено коміти 1d7a05c і 14f3fbe, D-411…D-415, розділ «Коло 2» у builder.md.

## Перевірки

- `npm run check` — зелений (contracts 6, api 43, web 47, scripts 4).
- `npm run build` — зелений.
- E2E не запускав (за вказівкою); змінені e2e-тести прочитано.
- Секретів, `any`, `@ts-ignore`, `eslint-disable`, `console.*` у нових змінах немає.

## AC

Без змін щодо кола 1, усі покриті:
AC-M4-01 ✓, AC-M4-02 ✓, AC-M4-03 ✓, AC-M4-04 ✓, AC-M4-05 ✓, AC-M4-06 ✓ (apps/api/src/auth/auth.test.ts — ліміт email+IP; новий тест ліміту IP — :194),
AC-M4-07 ✓ (apps/api/src/seed/admin.test.ts — плюс нові тести відмови сиду :47, :80).

## Зауваження кола 1 — незалежна перевірка

1. [важливо] Перший адміністратор у продакшні — **закрито.**
   - `apps/api/src/seed/admin.ts:66-76`: якщо `NODE_ENV=production` або хост `DATABASE_URL` не локальний, пароль `admin-local-only` → `UnsafeAdminSeedError`.
     Без `ADMIN_*` на нелокальній базі локальні значення не підставляються (теж помилка); у production без `ADMIN_*` — нікого, з попередженням.
     Помилка людською мовою з посиланням на setup.md. Тести перевіряють, що в БД нічого не записано.
   - Локальні e2e/CI не ламаються: `TEST_DATABASE_URL`/`DATABASE_URL` у CI і playwright.config — `localhost`; `reset-test.ts` передає сиду `DATABASE_URL` тестової бази.
   - `docs/setup.md:90-104`: `ADMIN_*` у переліку env для Render; окремий крок «Перший адміністратор» (Render Shell або локально з `NODE_ENV=production`
     без `apps/api/.env`); зміна пароля — новий `ADMIN_PASSWORD` + сід; «після першого входу змінити» прибрано.
2. Ліміт на IP — **закрито.** `apps/api/src/auth/auth.controller.ts:35-40, 56, 66`: друге правило — 50 за 15 хв з IP, успішний вхід повертає свою спробу
   (`RateLimitStore.refund`). Перевірка і запис обох правил — синхронно в одному `canActivate`; якщо відмовило будь-яке правило, не записується жодне. Тест :194.
3. Дубль класів поля — **закрито** (`inputClass` у `components/ui/field-parts.tsx`; TextField і PasswordField).
4. Ручні типи — **закрито** (`Pick<User, …>`, `FakeUser = User`, `FakeSession = Session` з `generated/prisma/client`).
5. Коментар `SESSION_SECRET` — **закрито** (`apps/api/.env.example:7`, узгоджено з D-408).
6. `console.warn` — **закрито** (`Logger('Seed')`).
7. Зміна `ADMIN_EMAIL` — **задокументовано** (setup.md:103-104, коментар у `seedAdmin`).
8. Preview-деплої Vercel — **задокументовано** (setup.md:106-107).

## Нове в колі 2 — перевірено

- Оболонка: стан чужої ролі («Увійти іншим записом» = вихід → вхід, «На сайт»), помилка виходу з повтором, збій `/auth/me` з текстом
  `sessionCheckFailed` і «На сайт» у шапці. Форма входу тепер використовує `InlineError` (`role="alert"` зберігся, e2e на нього спираються).
- `InlineError` отримав необов’язкові `actions`/`retryingText` — зворотно сумісно, наявні виклики не змінюються.

## Зауваження (за пріоритетом)

1. [дрібниця] docs/setup.md:98 — спосіб «Render Shell: `npm run db:seed -w @autohex/api`» розраховує на `tsx` і `prisma` (devDependencies `apps/api/package.json`).
   Якщо в Environment Render задано `NODE_ENV=production` (setup.md:91 так радить), `npm ci` за замовчуванням пропускає devDependencies —
   тоді в Shell не буде `tsx`, а в Build — `prisma`/`tsc`. Проблема деплою з M0, не M4, але новий крок на неї спирається.
   → Перевірити при першому деплої; за потреби в Build — `npm ci --include=dev` (одне речення в setup.md) або рекомендувати локальний спосіб.
2. [дрібниця] apps/api/src/seed/admin.ts:37-38 — `isLocalDatabase(undefined) === true`. Зараз безпечно (`prisma/seed.ts` без URL ходить на localhost),
   але це припущення неявне. → Лишити як є або в коментарі послатися на значення за замовчуванням у `prisma/seed.ts`.
3. [дрібниця] apps/api/src/seed/admin.ts:13 — у списку `PUBLIC_PASSWORDS` лише пароль, а `ADMIN_EMAIL=admin@autohex.local` з власним паролем у проді
   можливий. Не вразливість (пароль власний), лише косметика адреси. → Без дій або попередження в лог.
