# M0 «Платформа і дизайн-система» — звіт білдера

Гілка `module/m0-platform`. Статус для оркестратора: **готово до рев’ю** (progress.md не редагував, D-029).

## Перевірки

- `npm run check` — зелений: contracts 3, api 18, web 30, scripts 4 тестів.
- `npm run build` — зелений (contracts, api, web; `/design-system/error-preview` — динамічна, решта статичні).
- `npm run e2e` (`WEB_PORT=3100 API_PORT=4100 TEST_DATABASE_URL=…/autohex_m0_test`) — 54 пройдено, 2 пропущено
  (тести мобільного меню на desktop-проєкті — меню там немає).
- `prettier --check .` — зелений.

## Що зроблено

**Контракти** (`packages/contracts`): `apiErrorSchema` з переліком кодів, `apiMessages` (стандартні людські тексти для API і web),
`testMailSchema`, `TEST_NOW_HEADER`; Zod з локаллю `uk` як запасний текст (D-032).

**API** (`apps/api`):

- `common/` — `ApiException` (єдиний спосіб кинути помилку), `toApiError` + глобальний `ApiExceptionFilter` (будь-яка помилка → ApiError,
  невідома → `INTERNAL` «Щось пішло не так…», стек лише в лог), `ZodValidationPipe` (`fields` за шляхом `car.year`, `_form` для тіла).
- `configure-app.ts` — спільне для `main.ts` і тестів: власний JSON-парсер (зламаний JSON → `VALIDATION_ERROR`), фільтр, CORS,
  `TRUST_PROXY_HOPS`, middleware `x-test-now` лише при `NODE_ENV=test`.
- `clock/` — `Clock.now()` (AsyncLocalStorage, фіксується заголовком `x-test-now` лише в тестовому режимі).
- `rate-limit/` — `@RateLimit(...)` + `RateLimitGuard` + in-memory `RateLimitStore`, ключі `byIp`, `byBodyPhone()` (D-034, D-035).
- `mail/MailOutbox` — скринька mock-пошти для M6; `test-support/` — `GET /__test__/mail`, `POST /__test__/reset` (лише `NODE_ENV=test`, лише база `*_test`).
- `AppModule.forRoot({ testSupport })`; сід винесено в `src/seed/seed.ts` (порожній до M1/M2/M4), `prisma/seed.ts` його викликає.
- Порт `PORT ?? API_PORT ?? 4000`; dev — `scripts/dev.mjs` (tsc --watch + node --watch), бо tsx ламає DI (D-033).
- `db:reset:test` — `prisma/reset-test.ts`: створює базу за потреби, порожня схема → `migrate deploy` → сід, лише `*_test` (D-036).

**Web** (`apps/web`):

- `next.config.ts` — rewrite `/api/*` → `API_URL` (за замовчуванням `http://localhost:${API_PORT}`); скрипти `dev`/`start` на `WEB_PORT`.
- `lib/api.ts` — `apiFetch`, `ApiRequestError` (`code`, `status`, `fields`, людський `message`; мережа → `NETWORK`), `loadErrorMessage`;
  `lib/api-server.ts` — `serverApiFetch` для Server Components (пересилає `x-test-now` лише при `E2E_FORWARD_TEST_NOW=1`).
- `components/providers/query-provider.tsx` — TanStack Query: GET `retry: 1`, мутації `retry: 0`; підключено в `layout.tsx`.
- `components/ui`: нові `Textarea` (лічильник), `Select` (Radix), `Checkbox` (Radix, зона — весь рядок), `Badge` (5 тонів статусів M5),
  `Icon` (lucide), `QueryView` (4 стани блоку даних), `field-parts` (спільні підпис/помилка). `TextField` — рамка перенесена на `input`,
  щоб уся зона 48 px фокусувала поле (раніше input мав 44 px). `InlineError` — стан повтору «Завантажуємо…».
- Сторінки: `/privacy` (шаблон з позначкою «потребує перевірки юристом»), `not-found.tsx`, `error.tsx`, `global-error.tsx`
  (спільний `PageNotice`/`PageError` з телефоном для запису), вітрина `/design-system` — нові компоненти, статуси, іконки, живий блок «Дані з API»,
  прев’ю сторінки помилки `/design-system/error-preview` (D-040).
- E2E: `playwright.config.ts` піднімає API (збірка + `db:reset:test` + `NODE_ENV=test`) і web на портах з env; один воркер (D-037).
  `e2e/fixtures.ts` — `resetDb`, `freezeTime`, `readMail`, `adminPage` (заготовка, пропускає тест до M4). `helpers/dom.ts` — перевірка
  технічних слідів у тексті; `helpers/a11y.ts` — Radix `[role=checkbox]` міряється за `<label>`; `saveScreenshot` прибирає dev-бейдж Next.
  `smoke.spec.ts` видалено (покривається F-08/M0-pages); скріншоти `design-probe.spec.ts` тепер пишуться в `docs/screenshots/M0/`.
- Кореневі скрипти `db:migrate`, `db:seed`, `db:reset:test`; `.env.example` (api, web) доповнено; CI-джоб e2e отримав Postgres і
  `TEST_DATABASE_URL`; запуск і паралельні worktree описано в `docs/setup.md`.

## AC → тест

| AC       | Покриття                                                                                                                                                                                                   |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-M0-01 | `apps/web/e2e/flows/F-08.spec.ts:42` (/, /privacy, /design-system, 404 на 360 і 1440); також `apps/web/e2e/design-probe.spec.ts:6`, `:54`                                                                  |
| AC-M0-02 | `apps/web/e2e/design-probe.spec.ts:6` (CTA, ціни, слоти в першому екрані 360×740), `apps/web/e2e/flows/M0-pages.spec.ts:8` (шапка → /booking)                                                              |
| AC-M0-03 | `apps/web/e2e/flows/F-07.spec.ts:12` (500 → інлайн-помилка, повтор), `apps/web/src/components/ui/query-view.test.tsx:43`, `apps/web/src/lib/api.test.ts:79`; на блоці вітрини, бо `/services` — M1 (D-039) |
| AC-M0-04 | `apps/web/e2e/flows/F-07.spec.ts:66`                                                                                                                                                                       |
| AC-M0-05 | `apps/api/src/common/errors.test.ts:40`, `:52`, `:70`; клієнт — `apps/web/src/lib/api.test.ts:33`                                                                                                          |
| AC-M0-06 | `apps/web/e2e/flows/F-08.spec.ts:12`; також `apps/web/e2e/design-probe.spec.ts:121`                                                                                                                        |
| AC-M0-07 | `apps/web/e2e/flows/M0-pages.spec.ts:30` (`document.fonts.check`, D-038), `apps/web/e2e/design-probe.spec.ts:81`                                                                                           |
| AC-M0-08 | Перша частина (підсумок «Робота від 1 150 ₴, близько 1 год 15 хв» і URL) — `apps/web/e2e/design-probe.spec.ts:54`. Відкриття майстра на кроці «Дата і час» — M3 (D-031)                                    |
| AC-M0-09 | Не в M0: дані з `GET /branches/:slug/slots` — M2/M3 (D-031). Зараз статичні слоти з `site.ts`, кількість рядків перевіряє `design-probe.spec.ts:6`                                                         |
| AC-M0-10 | Посилання з симптомом — `apps/web/e2e/flows/M0-pages.spec.ts:21`. Послуга огляду й коментар у майстрі — M3 (D-031)                                                                                         |
| AC-M0-11 | Не в M0: дані з `GET /branches` — M2 (D-031). Статична версія (райони → Google Maps) — `apps/web/e2e/design-probe.spec.ts:40`                                                                              |

Інфраструктура без AC: rate limit — `apps/api/src/rate-limit/rate-limit.test.ts:41` і далі; `x-test-now` — `apps/api/src/clock/clock.test.ts:25`, `:41`;
`/__test__` лише в test — `apps/api/src/test-support/test-support.test.ts:42`, reset лише `*_test` — `:60`; 500 без стеку — `apps/api/src/common/errors.test.ts:78`;
QueryProvider — `apps/web/src/components/ui/fields.test.tsx:58`; rewrite `/api/*` — `apps/web/e2e/flows/M0-pages.spec.ts:117`; фікстури — `:126`;
axe serious/critical = 0 — `apps/web/e2e/flows/F-08.spec.ts:51`; `error.tsx` — `apps/web/e2e/flows/M0-pages.spec.ts:82`.

## Скріншоти (`docs/screenshots/M0/`, mobile 360×740 і desktop 1440×900)

`home-first-screen-*`, `home-full-*`, `home-quick-booking-*`, `design-system-*`, `privacy-*`, `F-07-not-found-*`, `F-07-error-inline-*`
(інлайн-помилка даних), `error-page-*` (сторінка помилки), `cyrillic-check-*`, `mobile-menu-mobile`.

## Свідомо не зроблено

- AC-M0-09, AC-M0-11 (дані з API філій і слотів) — M2/M3; частини AC-M0-08/10 про майстер — M3 (D-031). Головна на `site.ts`.
- F-07 кроки з `/services` і F-08 для `/services`, `/branches`, `/booking` — додають M1–M3 (масив `PUBLIC_PAGES` у `F-08.spec.ts`).
- `adminPage` — заготовка, що пропускає тест; вхід — M4.
- `MockMailSender` — M6; у M0 є лише `MailOutbox` і ендпоінт читання.
- `prisma migrate reset` не використовується: Prisma 7 блокує його для ІІ-агентів без згоди людини; замість нього — скидання схеми
  з перевіркою `_test` (D-036). Обходити блокування не пробував.

## Рішення

D-032 … D-040 у `docs/decisions.md`.

## Примітки для наступних модулів

- Ендпоінт з тілом: `@Body(new ZodValidationPipe(schema))`; помилки — `throw ApiException.conflict('…')` тощо.
- Ліміти: `@UseGuards(RateLimitGuard) @RateLimit({ name, limit, windowMs, key: byIp }, { …, key: byBodyPhone() })`.
- Час — лише `Clock.now()`. Сід — `apps/api/src/seed/seed.ts` (ідемпотентно, бо викликається і з `/__test__/reset`).
- Блок даних у web — `useQuery` + `apiFetch` + `<QueryView skeleton empty isEmpty>`.

## Коло 2

Перевірки: `npm run check` зелений (contracts 3, api 21, web 33, scripts 4), `npm run build` зелений,
`npm run e2e` (порти 3100/4100, база `autohex_m0_test`) — 54 пройдено, 2 пропущено (мобільне меню на desktop). Скріншоти перезнято.

**reviewer-r1**

1. [важливо] Ізоляція worktree: `PORT` і `API_URL` прибрано з `.env.example` (лишився коментар, що порти задаються в команді);
   у коді явний `API_PORT` перемагає `PORT` (API, `main.ts`) і `API_URL` (web, `apps/web/src/lib/api-url.ts`, тест `api-url.test.ts`).
   Перевірено на ділі командою з setup.md з `PORT=4000 API_URL=http://localhost:4000` в оточенні: API слухає 4100, `/api/health`
   через web 3100 відповідає з 4100 (на 4000 нічого не слухало). Знайдено і виправлено ще одну ваду: `npm run dev --workspaces`
   запускав API і web послідовно, тож web не стартував; тепер паралельно (D-041).
2. [важливо] AC-M0-02: перевірка «від 450 ₴» у першому екрані — `apps/web/e2e/design-probe.spec.ts:25`.
3. Ключ телефону для ліміту: `phoneKey` — лише цифри з кодом країни (`+380…`, `380…`, `0…` → один ключ); тест у `rate-limit.test.ts`.
   `uaPhoneSchema` не підходить як є: вона відхиляє `0671…`, а ключ потрібен і для таких номерів.
4. `RateLimitStore.sweep` раз на 500 записів прибирає ключі без свіжих міток; тест у `rate-limit.test.ts`.
5. Адреса API — одна функція `resolveApiUrl` для `next.config.ts`, `serverApiFetch` і e2e-фікстур; імпорти з contracts об’єднано.
6. `NEXT_PUBLIC_API_URL` прибрано з `apps/web/.env.example`.
7. `Checkbox` використовує `describedById`.
8. Нові компоненти (`field-parts`, `InlineError`, `PageNotice`) беруть іконки через `Icon`; у JSDoc `Icon` пояснено, що код прийнятої
   дизайн-проби імпортує lucide напряму і його не переписуємо.
9. 413 (`entity.too.large`) → окремий текст `apiMessages.tooLarge`; тест у `errors.test.ts`.
10. `seed.ts`, `reset-test.ts` — повідомлення про успіх через `process.stdout.write`.

**design-r1**

1. [важливо] Жовту смугу `border-l-8 border-accent` з `PageNotice` прибрано.
2. [важливо] Зміст /privacy видно на всіх ширинах (на мобільному — список під приміткою з підписом «Зміст», рядки 48 px; на десктопі
   sticky, як було); e2e перевіряє видимість змісту — `M0-pages.spec.ts`.
3. Посилання під підписом прапорця — новий слот `Checkbox.after` з відступом 40 px (24 прапорець + 16 gap), помилка вирівняна так само.
4. Плейсхолдери `TextField`/`Textarea` — `text-ink-muted` (контраст 6.9:1 на surface).
5. Сторінка помилки: «Сервер не відповів. Спробуйте ще раз за хвилину або запишіться телефоном.» `apiMessages.internal` в API не міняв:
   текст «Щось пішло не так. Спробуйте ще раз за хвилину.» для `INTERNAL` прямо задано spec 0.2.
6. `QueryView` отримав проп `errorMessage` для тексту з контекстом («Не вдалося завантажити ціни…»). Типовий текст «Не вдалося
   завантажити дані. Спробуйте ще раз.» і кнопку «Спробувати ще раз» лишив: це дослівна вимога AC-M0-03, F-07 у M1 перевіряє саме його.
7. «Рік випуску» на вітрині — без помилки (необов’язкове порожнє поле); помилку показує обов’язкова «Марка»: «Оберіть марку авто».
8. Вітрина: порядок полів як у майстрі M3 — марка, модель, рік, держномер, коментар, згода.
9. /privacy: h2 24/32, текст 18/20 (`lg:text-[2rem]`, `lg:text-xl`).
10. Тексти про cookie виправлено.
11. `body` — flex-колонка, `main` у `PageNotice` — `flex-1`: підвал на коротких сторінках дотягнуто до низу. У `main` вітрини й /privacy
    додано `w-full` (у flex-колонці `mx-auto` інакше стискав би ширину).
12. Примітку «Шаблон документа…» лишено (вимога spec M0); у `docs/setup.md` у розділі деплою додано нагадування: після перевірки
    юристом власник прибирає примітку.

Додатково: у `vitest.setup.ts` додано `cleanup` після кожного тесту (без globals Testing Library не чистила DOM між тестами).
Рішення — D-041.

## Коло 2b

Перевірки: `npm run check` зелений (contracts 3, api 24, web 33, scripts 4), `npm run build` зелений, `prettier --check .` зелений,
`npm run e2e` (3100/4100, `autohex_m0_test`) — 54 пройдено, 2 пропущено (мобільне меню на desktop). Змінились і перезняті
скріншоти `design-system-*` і `privacy-mobile`; решта не змінилась побайтово.

1. `docs/setup.md`: таблицю змінних і п. 2 розділу E2E вирівняно з D-041 — `API_PORT` → `PORT`, адреса API в web: `API_PORT` →
   `API_URL` → `localhost:4000`, Playwright передає web `API_PORT`; додано рядок `WEB_ORIGIN`.
2. `WEB_ORIGIN`: `resolveWebOrigin` (`apps/api/src/configure-app.ts`) — явний `WEB_PORT` перемагає `WEB_ORIGIN` з `apps/api/.env`;
   у `.env.example` `WEB_ORIGIN` закоментовано як «лише production»; тест `apps/api/src/configure-app.test.ts`.
3. `RateLimitStore`: `record` приймає вікно правила, `sweep` нічого не видаляє, поки вікно невідоме (0); тест у `rate-limit.test.ts`.
4. `npm run dev` — `scripts/dev.ts`: API і web паралельно з префіксами `[api]`/`[web]`; якщо один завершився, зупиняє другий і
   виходить з кодом помилки. `apps/api/scripts/dev.mjs` більше не використовує `node --watch` (той чекав змін після падіння) — сам
   перезапускає сервер після збірки і завершується, якщо API впав. Перевірено: з зайнятим портом 4100 `npm run dev` виходить з
   кодом 1 і повідомленням «[api] завершився (код 1) — зупиняю решту», web теж зупиняється; у нормальному запуску `/api/health`
   відповідає, після SIGINT процесів не лишається.
5. Текст сторінки помилки — константа `PAGE_ERROR_TEXT` (`apps/web/src/components/site/page-error-text.ts`), її беруть
   `PageError` і `M0-pages.spec.ts`.
6. Зміст /privacy на телефоні — постійне підкреслення (від lg — як було: приглушений текст, підкреслення на hover).
7. Вітрина: «Модель» — «Напр. Octavia», підказка змінюється з обраною маркою (Skoda → Octavia, Toyota → Corolla…), e2e це перевіряє;
   «Держномер» — «Напр. АА 1234 ВВ»; у «Ім’я» плейсхолдер прибрано.

design-r2, п. 3 (контекстний `errorMessage` для блоків цін і філій) — для M1, у M0 живого блоку цін немає.

## Коло 3

Перевірки: `npm run check` зелений (contracts 3, api 24, web 34, scripts 4), `npm run build` зелений, `npm run e2e` (3100/4100,
`autohex_m0_test`, разом з `M0-e2e.spec.ts` e2e-тестера) — 78 пройдено, 4 пропущено (тести лише для однієї ширини).

1. [блокер] Без мережі блок нескінченно показував скелетон: TanStack Query у режимі `online` ставив запит на паузу. У `makeQueryClient`
   для запитів і мутацій — `networkMode: 'always'` (D-042): запит падає в `apiFetch` з `NETWORK`, `QueryView` показує «Немає з’єднання
   з сервером. Перевірте інтернет і спробуйте ще раз.» з повтором; мутації так само не зависають на «Надсилаємо…». Працює для всіх
   майбутніх блоків без коду в них. Тест «F-07 offline» (`apps/web/e2e/flows/M0-e2e.spec.ts:45`) проходить на mobile і desktop;
   юніт — `apps/web/src/components/ui/fields.test.tsx`. Скріншоти `F-07-error-offline-*` перезнято.
2. «Select is changing from uncontrolled to controlled»: стан марки на вітрині стартує з `''` (Radix показує плейсхолдер), а не
   `undefined`. Перевірено консоллю браузера після вибору марки — попереджень 0.
