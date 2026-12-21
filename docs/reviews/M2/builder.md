# M2 «Філії» — звіт білдера

Гілка `module/m2-branches` (worktree `autohex-m2`). Статус для оркестратора: **готово до рев’ю** (progress.md не редагував, D-029).

## Перевірки

- `npm run check` — зелений: contracts 3, api 37 (з них нових 13), web 39 (нових 5), scripts 4.
- `npm run build` — зелений; `/` і `/branches` — динамічні (статус «відкрито зараз» залежить від часу), решта як у M0.
- `npm run e2e` (`WEB_PORT=3102 API_PORT=4102 TEST_DATABASE_URL=…/autohex_m2_test`) — **108 пройдено, 6 пропущено**
  (мобільне меню на desktop, десктопна шапка на mobile, фікстура `adminPage` до M4), 0 впало.
- `prettier --check .` — зелений.

## Що зроблено

- **Контракти** `packages/contracts/src/branches.ts`: `branchHoursSchema`, `branchSchema`, `branchListSchema`, `branchMessages`;
  у `test-support.ts` — `TEST_CLIENT_FETCH_HEADER` (D-200).
- **БД**: моделі `Branch`, `BranchHours` (без `bookings` — D-203), окрема міграція `apps/api/prisma/migrations/20261221185843_m2_branches`
  (+ `migration_lock.toml`, однаковий у всіх модулів). Сід `apps/api/src/seed/branches.ts` — 3 філії, графік на 7 днів, upsert (ідемпотентний).
- **API** `apps/api/src/branches/`: `GET /branches`, `GET /branches/:slug` (404 «Такої філії немає»); статус —
  `branch-status.ts` (Europe/Kyiv через `Intl`, «зараз» — з `Clock`). `BranchesService` експортується для M3.
- **Web**:
  - `/branches` (`app/branches/page.tsx`, `loading.tsx`, `page-shell.tsx`): список філій — назва, статус на зараз, адреса,
    телефон (`tel:`), «Записатися сюди» (`/booking?branch=<slug>`), «Маршрут» (Google Maps dir), розкривний графік на тиждень з виділеним сьогоднішнім днем.
  - Спільний рядок `components/branches/branch-row.tsx` (головна і `/branches`), скелетон за структурою рядка, порожній стан
    «Філії скоро з’являться. Поки що запишіться телефоном.» + «Подзвонити …», помилка «Не вдалося завантажити філії. Спробуйте ще раз.».
  - Головна: рядок героя (AC-M0-11, `components/home/hero-branches.tsx`) і секція «Філії» (`home-branches.tsx`) — з `GET /branches`;
    підвал — статус і телефони з API (`site/footer-branches.tsx`, D-206).
  - Дані — у HTML із сервера (`lib/prefetch.ts` + `HydrationBoundary`), клієнтські блоки — `QueryView` з тим самим кешем (D-200).
  - UI-кит: `Disclosure` (Radix Collapsible), `Skeleton tone="dark"`, `InlineError tone="dark"` (D-207); показано на `/design-system`.
  - `F-08.spec.ts`: `/branches` додано в `PUBLIC_PAGES` (без горизонтальної прокрутки, зони ≥ 48, axe — зелені).
- Тест `test-support.test.ts`: сід замокано (тепер він пише в таблиці, а тест перевіряє лише скидання).

## Критерії приймання

| AC       | Чим перевірено                                                                                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-M2-01 | `apps/web/e2e/flows/F-03.spec.ts:15` (3 філії, адреса, телефон, статус у браузері); `apps/api/src/branches/branches.test.ts:51` (API)                                                           |
| AC-M2-02 | `apps/api/src/branches/branch-status.test.ts:21`; `apps/api/src/branches/branches.test.ts:72`; `apps/web/e2e/flows/F-03.spec.ts:94` (сторінка й підвал), `:115` (API на тестовій базі)          |
| AC-M2-03 | `apps/web/e2e/flows/F-03.spec.ts:15` (`href="tel:+380…"` у кожному рядку); `apps/web/src/lib/branches.test.ts:37`                                                                               |
| AC-M2-04 | `apps/web/e2e/flows/F-03.spec.ts:15` — клік «Записатися сюди» в Позняках → `/booking?branch=pozniaky`. **«Філія вже обрана» в майстрі перевіряє M3** (майстра `/booking` ще немає)              |
| AC-M2-05 | `apps/api/src/branches/branches.test.ts:96`; `apps/web/e2e/flows/F-03.spec.ts:129` (API і через rewrite `/api`)                                                                                 |
| AC-M0-11 | `apps/web/e2e/flows/M2-branches.spec.ts:124` (текст, посилання на точку в Google Maps з координат сиду, `_blank`, висота ≥ 48), `:151` (2 філії з даних → «2 філії в Києві: Оболонь · Позняки») |
| AC-M0-09 | **Не зроблено свідомо**: `GET /branches/:slug/slots` за spec належить M3. Табло «Найближчий вільний час» і кнопки «Записатися на 12:30» лишились на демо-слотах `site.ts`; підключає M3         |

Стани (скіл ui-states), `apps/web/e2e/flows/M2-branches.spec.ts`: завантаження `:45`, порожній `:66`, помилка 500 і повтор `:82`,
немає мережі `:108`, герой і секція головної — скелетон, помилка, повтор оновлює й підвал `:165`, без помилок гідратації в консолі `:205`.

## Скріншоти — `docs/screenshots/M2/` (mobile 360×740, desktop 1440×900)

`F-03-branches` (успіх), `F-03-branches-schedule` (графік розкрито), `F-03-branches-evening` (зачинено, 19:30),
`branches-loading`, `branches-empty`, `branches-error`, `home-loading`, `home-error` (перший екран).

## Рішення

D-200…D-207 у `docs/decisions.md`: prefetch + HydrationBoundary і e2e-заголовок; адреса без міста; формат і фільтр відповіді;
`bookings` додає M3; район з назви; тексти статусу й графіка; підвал з API; темний `InlineError`.

## Свідомо не зроблено

- AC-M0-09 (слоти) — M3.
- Перевірка «філія вже обрана» (AC-M2-04, F-03 крок 3) — M3.
- «Запис за хвилину» і `/privacy` беруть назви й адреси філій зі статичного `site.ts` (час від них не залежить); швидкий запис підключить до даних M3.
- `/branches?branch=<slug>` (точка на карті) — M7.

## Для злиття (оркестратору)

Конфлікти очікую лише в спільних файлах: `schema.prisma` (свої моделі в кінці), `packages/contracts/src/index.ts`,
`apps/api/src/app.module.ts`, `apps/api/src/seed/seed.ts`, `apps/api/src/test-support/test-support.test.ts` (мок сіду), `F-08.spec.ts` (`PUBLIC_PAGES`),
`apps/web/src/lib/site.ts`, `apps/web/src/app/page.tsx`.

`docs/decisions.md` після додавання D-200…D-207 переформатовано prettier (таблиця стала ширшою, змінились усі рядки —
інакше CI `format:check` червоний). При злитті з M1/M4: взяти рядки обох гілок і запустити `npx prettier --write docs/decisions.md`.
