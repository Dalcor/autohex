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
