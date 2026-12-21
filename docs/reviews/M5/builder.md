# M5 «Адмінка: заявки» — звіт білдера

Гілка `module/m5-admin-bookings` (worktree `autohex-m5`, від `module/m3-booking`, D-045), злито `autohex-step1`
(фінального M3 там ще не було — лише документи). Статус для оркестратора: **готово до рев’ю** (progress.md не редагував, D-029).
Порти 3105/4105, бази `autohex_m5`, `autohex_m5_test`.

## Перевірки

- `npm run check` — зелений: contracts 27, api 106, web 86, scripts 15 тестів.
- `npm run build` — зелений; `/admin/bookings`, `/admin/bookings/[id]` — динамічні.
- `npm run e2e` (`WEB_PORT=3105 API_PORT=4105 TEST_DATABASE_URL=…/autohex_m5_test`) — **348 пройдено, 12 пропущено, 0 впало** (7,6 хв; пропущені — тести лише для однієї ширини: M0, F-15 desktop, AC-M5-09 desktop).
- `prettier --check .` — зелений.

## Що зроблено

**Контракти** (`packages/contracts/src/admin-bookings.ts`): підписи статусів і табів, таблиця дозволених переходів
(`bookingStatusTransitions`, `canChangeStatus`, `isFinalStatus`), тексти кнопок, тексти помилок і тосту; `adminBookingsQuerySchema`
(status через кому, branch, dateFrom/dateTo, q, page, pageSize ≤ 100, sort), `adminBookingListSchema` з `counts`, `adminBookingSchema`
(картка з послугами й історією), `changeBookingStatusSchema` (без повернення в «Нова», причина ≤ 500), `updateAdminBookingSchema`
(нотатка ≤ 1000, `startsAt`).

**БД**: модель `BookingStatusChange` точно за спекою (+ індекс `bookingId, createdAt`), окрема міграція
`20261221212501_m5_booking_history`; у `Booking` додано лише зв’язок `history` (колонок не додано), `User` не змінено (D-500).

**API** (`apps/api/src/admin-bookings/`), під `AdminAuthMiddleware` M4:

- `GET /admin/bookings` — фільтри, пошук (D-507), сортування, 20 на сторінку, лічильники табів за тими ж філією/періодом/пошуком (D-502).
- `GET /admin/bookings/:id` — заявка, послуги (порядок прайсу), історія з ім’ям адміністратора; перший запис «Створено клієнтом» — з `createdAt` (D-501).
- `PATCH /admin/bookings/:id/status` — лише дозволені переходи, 409 з поясненням; умовний update проти одночасних змін (D-508);
  запис в історію з `userId` і причиною; подія `BookingEvents.emitStatusChanged` після коміту (D-503).
- `PATCH /admin/bookings/:id` — нотатка (порожня → null) і перенесення часу з перевіркою графіка й місткості під `FOR UPDATE` (D-504).
- 409 з найближчими вільними часами винесено в `SlotsService.conflict`, M3 `BookingsService` делегує туди (D-509).

**Web**:

- Дизайн-система (`components/ui`, показано на `/design-system`): `Toast` (Radix Toast, 4 с), `ConfirmDialog` (Radix AlertDialog, фокус на
  «Не скасовувати», на телефоні — панель унизу), `Pagination` («1 2 3», посилання), `FilterTabs` (таби-посилання з лічильниками).
- `/admin/bookings` (`components/admin/bookings/bookings-page.tsx`): H1, таби «Нові / Підтверджені / В роботі / Виконані / Скасовані / Усі»
  з лічильниками, пошук (пауза 400 мс), філія і період (на телефоні — за кнопкою «Філія і період», D-511), «Скинути»; таблиця на десктопі,
  рядки-посилання зі стрілкою на телефоні (D-512); пагінація; автооновлення 30 с і у фоновій вкладці; заголовок вкладки «(3) AutoHex Адмінка» (D-506).
  Стани: скелетон 10 рядків, «Заявок ще немає…», «За цими фільтрами заявок немає» + «Скинути фільтри», порожній таб (D-510), помилка з повтором,
  помилка фонового оновлення над списком (D-513).
- `/admin/bookings/[id]` (`booking-detail.tsx`): клієнт з «Зателефонувати» (`tel:`), візит, філія, авто, послуги з цінами і «Разом», коментар;
  статус і кнопки наступних статусів (лише дозволені), «Скасувати» → діалог з причиною; тост «Статус змінено: …»; нотатка з автозбереженням
  через 1 с або при втраті фокусу, «Зберігаємо…/Збережено/помилка + Зберегти ще раз» (D-514); історія з ім’ям і часом. Стани: скелетон,
  помилка з повтором, «Такої заявки немає» + «До списку заявок», 409 — текст з API і свіжа заявка.
- Шапка: таб «Заявки» прихований і на десктопі, поки розділ один (D-505).
- `(panel)/layout.tsx` обгортає адмінку в `ToastProvider`.

## Критерії приймання → тести

| AC       | Юніт / API                                                                                                                               | E2E (mobile 360 і desktop 1440)                                                          |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| AC-M5-01 | `apps/api/src/admin-bookings/admin-bookings.test.ts:115`, `apps/web/src/lib/admin-bookings.test.ts:49`                                   | `apps/web/e2e/flows/F-02-admin.spec.ts:17`                                               |
| AC-M5-02 | `apps/api/src/admin-bookings/admin-bookings.test.ts:147`, `apps/web/src/lib/admin-bookings.test.ts:59`                                   | `apps/web/e2e/flows/F-13.spec.ts:12`                                                     |
| AC-M5-03 | `apps/api/src/admin-bookings/admin-bookings.test.ts:156`, `apps/web/src/lib/admin-bookings.test.ts:28`                                   | `apps/web/e2e/flows/F-14.spec.ts:48` (крок 2, посилання в новій вкладці)                 |
| AC-M5-04 | `apps/api/src/admin-bookings/admin-bookings.test.ts:167`, `:182`                                                                         | `apps/web/e2e/flows/F-14.spec.ts:48` (крок 3)                                            |
| AC-M5-05 | `apps/api/src/admin-bookings/admin-bookings.test.ts:239`, `apps/web/src/components/admin/bookings/booking-card.test.tsx:75`              | `apps/web/e2e/flows/F-11.spec.ts:15` (крок 4)                                            |
| AC-M5-06 | `apps/api/src/admin-bookings/admin-bookings.test.ts:262`, `packages/contracts/src/admin-bookings.test.ts:13`, `booking-card.test.tsx:88` | `apps/web/e2e/flows/F-11.spec.ts:15` (крок 5 + PATCH → 409)                              |
| AC-M5-07 | `apps/api/src/admin-bookings/admin-bookings.test.ts:306`                                                                                 | `apps/web/e2e/flows/F-12.spec.ts:23`                                                     |
| AC-M5-08 | `apps/api/src/admin-bookings/admin-bookings.test.ts:328`, `booking-card.test.tsx:52`, `packages/contracts/src/admin-bookings.test.ts:76` | `apps/web/e2e/flows/F-11.spec.ts:15` (крок 3, після перезавантаження нотатка на місці)   |
| AC-M5-09 | —                                                                                                                                        | `apps/web/e2e/flows/M5-states.spec.ts:213` (390×844, лише mobile)                        |
| AC-M5-10 | `apps/api/src/admin-bookings/admin-bookings.test.ts:205`, `apps/web/src/lib/admin-bookings.test.ts:34`                                   | `apps/web/e2e/flows/F-14.spec.ts:48` (крок 4, сторінка 3 — 5 рядків, «Усі» → сторінка 2) |

Додатково: недозволені переходи й повтор статусу — `admin-bookings.test.ts:283`; одночасні зміни — `:296`; перенесення часу — `:341`;
401 без входу — `:367`; картка і 404 — `:216`; період і сортування — `:189`. Стани UI — `M5-states.spec.ts:44` (скелетон, помилка, повтор),
`:75` (без мережі), `:91` (порожній таб), `:112` (картка: скелетон, помилка, 404), `:146` (конфлікт 409), `:171` (статус без мережі),
`:190` (нотатка не зберіглась). `F-12.spec.ts:64` — «Не скасовувати». F-10 і F-15 (M4) оновлено: таб у шапці відсутній на обох ширинах (D-505),
`GET /api/admin/bookings` адміністратором — 200.

## Скріншоти (`docs/screenshots/M5/`, кожен — `-mobile` і `-desktop`)

Успіх: `F-02-admin-list`, `F-11-admin-booking`, `F-11-admin-note-saved`, `F-11-admin-booking-confirmed` (тост), `F-11-admin-booking-done`,
`F-12-cancel-dialog`, `F-12-cancelled`, `F-13-admin-new-arrived`, `F-14-admin-filters`.
Порожні: `F-13-admin-empty`, `F-14-admin-filtered-empty`, `M5-list-empty-tab`, `M5-booking-not-found`.
Завантаження: `M5-list-loading`, `M5-booking-loading`. Помилки: `M5-list-error`, `M5-booking-error`, `M5-note-error`.
Конфлікт / недозволений перехід: `M5-status-conflict`.

## Свідомо не зроблено

- **UI перенесення часу** — лише API `PATCH /admin/bookings/:id { startsAt }` з тестом; у спеці UI картки перенесення немає і AC немає (D-504).
- **Листи на зміну статусу** — лише подія `onStatusChanged` (M6/M11).
- **Сід демо-заявок для dev** — не додавав: e2e і тести створюють заявки самі.

## Для злиття з M6

Спільні файли: `apps/api/prisma/schema.prisma` (M5 додає рядок `history` у `Booking` і модель в кінці), `booking-events.ts`
(M5 додає `onStatusChanged/emitStatusChanged` і спільний приватний `run`; `onCreated/emitCreated` поводяться як раніше),
`bookings.service.ts` (`conflict` делегує в `SlotsService.conflict`). Міграція M5 — окремий файл.
