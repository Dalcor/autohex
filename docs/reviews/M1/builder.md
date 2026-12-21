# M1 «Послуги і ціни» — звіт білдера (коло 1)

Гілка `module/m1-services`, worktree `autohex-m1`. Порти web 3101 / api 4101, бази `autohex_m1`, `autohex_m1_test`
(+ `autohex_m1_services_test` для інтеграційних тестів API).

## Перевірки

- `npm run check` (з `TEST_DATABASE_URL=…/autohex_m1_test`) — зелений: юніт-тести contracts 3, api 30, web 43, scripts 4.
- `npm run build` — зелений; `/services` — статичний каркас, дані — клієнтський блок (D-105).
- `npm run e2e` (увесь набір, `WEB_PORT=3101 API_PORT=4101 TEST_DATABASE_URL=…/autohex_m1_test`) — **115 passed, 7 skipped**
  (skip — тести лише для mobile або лише для desktop і фікстура `adminPage` до M4), 0 failed.

## Що зроблено

- **Контракт** `packages/contracts/src/services.ts`: `priceTypeSchema`, `serviceSchema`, `servicesResponseSchema`.
- **Модель і міграція** `apps/api/prisma/migrations/20261221185838_m1_services` (`ServiceCategory`, `Service`, enum `PriceType`), без `bookingItems` (D-100).
- **Сид** `apps/api/src/seed/services.ts`: 8 категорій, 20 послуг з таблиці spec, slug-и (`wheel-alignment-3d`, `diagnostics-general`, `oil-change`, `brake-pads-front` …),
  описи 1–2 речення, 6 популярних (D-102); створює лише відсутні записи (D-103). `seed.ts` викликає `seedServices` одним рядком.
- **API** `apps/api/src/services/`: `GET /services` — активні послуги за `sortOrder`, без порожніх категорій (D-101).
- **Web**:
  - `/services` (`apps/web/src/app/services/page.tsx`): H1, каталог, примітка «Ціни за роботу. Запчастини — за чеком або ваші.», запис на безкоштовний огляд.
  - `components/services/services-catalog.tsx`: липкі таби категорій під шапкою (горизонтальний скрол на мобільному, активний — акцент + `aria-current`, scroll-spy, глибоке посилання `#tires`),
    рядки «назва + опис — тривалість — ціна — Записатися» (рядок не клікабельний, лише кнопка), скелетон 3 × 4, порожній стан, помилка.
  - Новий компонент дизайн-системи `components/ui/anchor-tabs.tsx` (`AnchorTabs` + `useAnchorSpy`), показаний на `/design-system` (розділ «Навігація»).
  - Головна: секція «Популярні послуги» (`components/home/popular-services.tsx`) з `GET /services` (`isPopular`), посилання «Усі послуги і ціни»; 4 стани, помилка — «Не вдалося завантажити ціни. Спробуйте ще раз.»
  - `lib/format.ts`: `formatServicePrice` («безкоштовно» для 0), `formatDuration` (дубль у `quick-booking.tsx` прибрано).
- **E2E**: `e2e/flows/F-01.spec.ts`, `e2e/flows/M1-services.spec.ts`, `/services` у F-07 і в `PUBLIC_PAGES` F-08 (axe, 360 px, зони ≥ 48).
- Інфраструктура тестів: `apps/api/test/test-db.ts` (окрема база на набір інтеграційних тестів); фейковий Prisma в `test-support.test.ts` приймає будь-яку модель для сиду.

## AC → тест

| AC                              | Покриття                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-M1-01                        | API: `apps/api/src/services/services.test.ts:36`; формат ціни: `apps/web/src/lib/format.test.ts:23`; рендер: `apps/web/src/components/services/services-catalog.test.tsx:74`; браузер (8 категорій, 20 рядків, формат кожної ціни, посилання): `apps/web/e2e/flows/F-01.spec.ts:55`                                                                                                    |
| AC-M1-02                        | `GET /services` на справжній БД — послуга з `isActive=false` зникає, категорія без активних — теж: `apps/api/src/services/services.test.ts:77`. Сторінка показує рівно те, що повертає API (порівняння DOM з `GET /api/services`): `apps/web/e2e/flows/F-01.spec.ts:55`. Окремого e2e з вимкненням послуги в БД немає: для цього потрібен службовий ендпоінт, якого spec не передбачає |
| AC-M1-03                        | 390 px, дотик до «Гальма», прокрутка під липкі таби, `aria-current`, таби під шапкою: `apps/web/e2e/flows/F-01.spec.ts:92`; F-01 «Ходова» на 360/1440: `apps/web/e2e/flows/F-01.spec.ts:21`; логіка табу: `apps/web/src/components/services/services-catalog.test.tsx:113`                                                                                                             |
| AC-M1-04                        | Перехід на `/booking?service=wheel-alignment-3d`: `apps/web/e2e/flows/F-01.spec.ts:21`, посилання кожного рядка: `apps/web/src/components/services/services-catalog.test.tsx:101`. «Послуга вже обрана на кроці «Послуги»» — M3 (D-106)                                                                                                                                                |
| AC-M1-05                        | Головна: усі `isPopular` з API (6) з цінами й посиланням у запис: `apps/web/e2e/flows/F-01.spec.ts:114`; 4–6 у сиді: `apps/api/src/services/services.test.ts:112`; фільтр і ціни: `apps/web/src/components/services/services-catalog.test.tsx:164`                                                                                                                                     |
| AC-M0-03 для `/services` (F-07) | `apps/web/e2e/flows/F-07.spec.ts:43`, `apps/web/src/components/services/services-catalog.test.tsx:149`                                                                                                                                                                                                                                                                                 |
| Стани                           | Завантаження: `apps/web/e2e/flows/M1-services.spec.ts:31`, `:158`; порожньо: `:46`, `:194`; помилка/мережа: `:64`, `:168`, F-07 `:43`; успіх: `:72`                                                                                                                                                                                                                                    |

## Скріншоти (`docs/screenshots/M1/`, mobile 360×740 і desktop 1440×900)

`services`, `services-first-screen`, `services-loading`, `services-empty`, `F-07-services-error`, `F-01-home`, `F-01-services` (після табу «Ходова»),
`home-popular`, `home-popular-loading`, `home-popular-empty`, `home-popular-error`. Оновлено й M0-скріншоти головної та вітрини (новий блок і таби).

## Рішення

D-100 … D-106 у `docs/decisions.md`.

## Свідомо не зроблено

- Крок 5 F-01 і друга половина AC-M1-04 (послуга обрана в майстрі, «Обрано 1: 900 ₴») — майстра запису ще немає, це M3 (D-106).
- Ціни в герої і «Записі за хвилину» лишилися статичними з `site.ts` (D-031, D-106): spec M1 вимагає API лише для «Популярних послуг»; значення збігаються із сидом.
- Телефон у порожньому стані — `contactPhone` (Оболонь) з `site.ts`, а не з `GET /branches` (D-104): філії — M2.
- Серверного рендеру цін (SEO) немає — каталог вантажиться в браузері, щоб F-07 і стани перевірялись як вимагає spec (D-105).

## Коло 2

Відповідь на `reviewer-r1.md` і `design-r1.md` (обидва — у цій теці).

**Перевірки:** `npm run check` **без** `TEST_DATABASE_URL` — зелений (contracts 3, api 32, web 44, scripts 4); `npm run build` — зелений;
`npm run e2e` (увесь набір, 3101/4101, `autohex_m1_test`) — **115 passed, 7 skipped**, 0 failed. Скріншоти `docs/screenshots/M1/` перезняті (22 файли).

| Зауваження                                             | Що зроблено                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| reviewer №1 (важливо): спільна `autohex_services_test` | `apps/api/test/test-db.ts`: без `TEST_DATABASE_URL` база — від теки worktree (`autohex-m1` → `autohex_m1_services_test`), плюс `pg_advisory_lock` на весь набір на окремому з’єднанні. Перевірено: два одночасні `vitest run src/services` в одній копії — обидва зелені. Тести назви: `apps/api/test/test-db.test.ts:5`, `:12`. `docs/setup.md`, D-107 |
| reviewer №8: БД недоступна                             | Коротка помилка «PostgreSQL недоступний (host). … запустіть `npm run db:up` або задайте TEST_DATABASE_URL» замість стеку                                                                                                                                                                                                                                |
| reviewer №3                                            | `formatServicePrice(s: Pick<Service, 'priceType' \| 'priceUah'>)` з контракту                                                                                                                                                                                                                                                                           |
| reviewer №4                                            | Мертве `durationLabel` прибрано з `site.ts`                                                                                                                                                                                                                                                                                                             |
| reviewer №5                                            | На ≥1024 порядок «назва — ціна — тривалість — кнопка», як у spec (D-110)                                                                                                                                                                                                                                                                                |
| reviewer №6                                            | `useAnchorSpy` рахує активний таб одразу після монтування (відновлена прокрутка)                                                                                                                                                                                                                                                                        |
| reviewer №7                                            | Немає жодної `isPopular` → перші 6 послуг прайсу; «Послуги оновлюються» лише для порожнього каталогу (D-108); `apps/web/src/components/services/services-catalog.test.tsx` — тест «послуги є, але жодна не популярна»                                                                                                                                   |
| reviewer №2 (D-105)                                    | Без змін — оркестратор виносить власнику                                                                                                                                                                                                                                                                                                                |
| design №1 (важливо): опис на 360                       | Сітка рядка: назва \| ціна, опис `col-span-2` на всю ширину, тривалість \| кнопка; скелетон на тих самих класах `ROW`/`CELL`. Сторінка на 360 коротша приблизно на 500 px; e2e перевіряє ширину опису > 85 % рядка (`apps/web/e2e/flows/M1-services.spec.ts`, тест «успіх»)                                                                             |
| design №2: «дані» → «прайс»                            | **Не застосовано** (D-109): AC-M0-03 і F-07 вимагають для `/services` дослівно «Не вдалося завантажити дані. Спробуйте ще раз.»; spec білдер не змінює. Потрібне рішення власника, якщо текст має бути іншим                                                                                                                                            |
| design №3                                              | Примітка «Ціни за роботу…» — лише в стані успіху (і на `/services`, і на головній); e2e порожнього стану перевіряє, що її немає                                                                                                                                                                                                                         |
| design №4                                              | Одне формулювання `PRICE_NOTE` (`components/services/price-note.ts`) на обох сторінках, на головній далі — гарантія і погодження допрацювань                                                                                                                                                                                                            |
| design №5                                              | `HeaderNav` (клієнтський) і мобільне меню: `aria-current="page"`, підкреслення 2 px ink; e2e — тест «успіх» на desktop                                                                                                                                                                                                                                  |
| design №6                                              | Знімки секції «Популярні послуги» — з нелипкою шапкою, заголовок видно                                                                                                                                                                                                                                                                                  |

Нові рішення: D-107 … D-110.
