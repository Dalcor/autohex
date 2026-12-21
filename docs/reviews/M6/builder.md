# M6 «Сповіщення» — звіт білдера

Гілка `module/m6-notifications` (worktree `autohex-m6`, від `module/m3-booking`, D-045; злито `autohex-step1`).
Статус для оркестратора: **готово до рев’ю** (progress.md не редагував, D-029).

## Перевірки

- `npm run check` — зелений: contracts 20, api 110 (нових для M6: `notifications.test.ts` 8, `templates.test.ts` 6,
  `mail-config.test.ts` 4, `resend-mail-sender.test.ts` 2), web 75, scripts 15.
- `npm run build` — зелений.
- `npm run e2e` (`WEB_PORT=3106 API_PORT=4106 TEST_DATABASE_URL=…/autohex_m6_test`) після злиття `autohex-step1`: **325 пройдено, 11 пропущено** (сценарії однієї ширини), 0 впало; M6 — 4 з 4, F-02 з кроком 9 — зелений.
- Ручна перевірка AC-M6-04 на збірці: `MAIL_PROVIDER=real RESEND_API_KEY= node apps/api/dist/main.js` → у лог
  `ERROR [Bootstrap] API не запущено: MAIL_PROVIDER=real потребує RESEND_API_KEY`, код виходу 1 (перед ним Nest друкує свій стек ініціалізації).

## Що зроблено

- **Контракти**: `packages/contracts/src/notifications.ts` (назви шаблонів, статуси, схеми тестових ендпоінтів);
  `formatUAH` / `formatDuration` перенесено в `packages/contracts/src/format.ts`, `apps/web/src/lib/format.ts` реекспортує (D-653).
- **БД**: `NotificationLog`, enum `NotificationChannel` / `NotificationStatus` точно за spec + індекс `bookingId`; окрема міграція
  `apps/api/prisma/migrations/20261221212330_m6_notifications`. **Модель `Booking` не змінено** (журнал без FK, D-651).
- **Адаптер пошти** `apps/api/src/mail/`: `MailSender` (абстрактний клас-токен), `MockMailSender` (у `MailOutbox` + лог;
  `failNext(n)` для тестів), `ResendMailSender` (`fetch` на `https://api.resend.com/emails`, таймаут 10 с, не 2xx → помилка),
  `resolveMailConfig` за D-607 (D-652), глобальний `MailModule` з фабрикою.
- **Старт API** (`apps/api/src/main.ts`, `startup-error.ts`): `abortOnError: false` → «API не запущено: …» у лог і `exit 1`.
- **Сповіщення** `apps/api/src/notifications/`: `NotificationsService` підписується на `BookingEvents.onCreated` (D-314), читає заявку
  з БД, надсилає лист філії на `Branch.email` і (якщо є email) клієнту; повтори 1/5/30 с (D-650), журнал (D-651); `cancelPending()`
  під час зупинки й `POST /__test__/reset`. `BookingsService` M3 не змінено.
- **Шаблони** `templates.ts`: тема філії «Нова заявка AH-1 · Оболонь · чт 14.01 10:00», тіло — коли, філія, клієнт, телефон
  (`tel:`), email, авто, коментар, послуги з цінами, разом, «Відкрити заявку» → `<сайт>/admin/bookings/<id>`. Тема клієнта
  «Ви записані в AutoHex на чт, 14 січня, 10:00», номер, адреса, «Маршрут», телефон філії, послуги, «Деталі запису» → сторінка успіху.
  HTML + текстова версія, без зображень і зовнішніх ресурсів, дані екрановані (D-654, D-656).
- **Тестові ендпоінти** (лише `NODE_ENV=test`): `GET /__test__/notifications`, `POST /__test__/mail/fail { count }` (D-655).
- **E2E**: F-02 крок 9 (лист філії), новий `apps/web/e2e/flows/M6-notifications.spec.ts`; хелпер `walkToReview`/`fillDetails`
  приймає `email`.
- **Документи**: D-650…D-656, `docs/setup.md` (пошта після M6, тестові ендпоінти), `apps/api/.env.example`, ідея листа про статус у `docs/ideas.md`.

## AC → тести

| AC       | Тести                                                                                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-M6-01 | `apps/api/src/notifications/notifications.test.ts:79`, `apps/api/src/notifications/templates.test.ts:53`, `apps/web/e2e/flows/F-02.spec.ts:28` (крок 9 — `:169`), `apps/web/e2e/flows/M6-notifications.spec.ts:32`                  |
| AC-M6-02 | `apps/api/src/notifications/notifications.test.ts:106`, `apps/api/src/notifications/templates.test.ts:73`, `apps/api/src/notifications/templates.test.ts:109`, `apps/web/e2e/flows/M6-notifications.spec.ts:32`                     |
| AC-M6-03 | `apps/api/src/notifications/notifications.test.ts:131` (201 + FAILED), `:147` (вдалий повтор → SENT), `:158` (4 спроби), `apps/web/e2e/flows/M6-notifications.spec.ts:87` (клієнт у браузері бачить «Ви записані», журнал — FAILED) |
| AC-M6-04 | `apps/api/src/mail/mail-config.test.ts:14` (текст помилки), `apps/api/src/mail/mail-config.test.ts:57` (застосунок не створюється, рядок логу); ручна перевірка на збірці — вище                                                    |

Додатково: Resend без справжніх запитів — `apps/api/src/mail/resend-mail-sender.test.ts:12`, `:45`; mock у production і `MAIL_FROM` —
`apps/api/src/mail/mail-config.test.ts:25`, `:39`; HTML без зображень і з екрануванням — `apps/api/src/notifications/templates.test.ts:113`;
скасування повторів — `apps/api/src/notifications/notifications.test.ts:168`; honeypot без листів — `:189`.

## Скріншоти (`docs/screenshots/M6/`)

UI сайту M6 не додає. Знімки HTML-листів (як їх показує браузер поштового клієнта) і сторінки успіху при збої пошти, mobile 360 і desktop 1440:
`mail-booking-created-admin-*.png`, `mail-booking-created-customer-*.png`, `AC-M6-03-success-without-mail-*.png`.

## Свідомо не зроблено

- **Листи про зміну статусу** — spec M6 їх не описує; `BookingEvents.onStatusChanged` не додано (D-656, ідея — `docs/ideas.md`).
  Якщо M5 додасть подію, підписка — в `NotificationsService.onModuleInit` за тим самим зразком.
- **Повтори переживають перезапуск API** — ні: повтори в пам’яті (D-650); лист, що не дійшов, лишається `FAILED` у журналі.
- **Відображення `NotificationLog` в адмінці** — spec не вимагає; поле `error` не показується ніде, крім БД і логу.
- **Справжній Resend не викликався** — лише тест з підміненим `fetch` (реєстрація й листи заборонені). Перевірити з ключем власника
  перед запуском (docs/setup.md, «Resend — як отримати ключ»).

## Коло 2

Зауваження: `docs/reviews/M6/design-r1.md` (НЕ ПРИЙНЯТО, 1 важливе + 7 дрібниць), `docs/reviews/M6/reviewer-r1.md` (ПРИЙНЯТО, 7 дрібниць).
Закрито все, крім пункту 5 design (примітка «ціна роботи, запчастини окремо» на сайті M2/M3 — поза M6; у листі клієнту додано).

**Design (D-659):**

1. «Деталі запису» → **«Переглянути запис»** — і в HTML, і в тексті (`Переглянути запис: <посилання>`). Тест: `apps/api/src/notifications/templates.test.ts:73`, `apps/web/e2e/flows/M6-notifications.spec.ts:32`.
2. Повтори дати й філії в листі клієнту прибрано: рядка «Коли» немає, філія й час — лише в підзаголовку (`templates.test.ts:73` рахує входження).
3. Телефон філії — один раз, як `tel:`-посилання у фразі про перенесення; рядок «Телефон філії» прибрано.
4. «Маршрут» — друга кнопка з контуром 2 px, висота 56 px (e2e перевіряє ≥ 44 для обох кнопок).
5. Під сумою в листі клієнту — «Ціна роботи, запчастини окремо.» (HTML і текст); у листі філії її немає.
6. Кнопки — таблиці (Outlook малює тло комірки); ширина 560 — `max-width` + MSO-контейнер (`templates.test.ts:147`).
7. Лист філії: «Відкрити заявку» одразу під даними клієнта, прайс нижче; e2e перевіряє, що кнопка в першому екрані 360×740.
8. Жовту смугу над карткою прибрано.

**Reviewer:**

1. `formatServicePrice` і `formatTotal` — у `packages/contracts/src/format.ts`, сайт реекспортує (M3 не зламано: web 75 тестів і e2e M3 зелені) — D-657.
2. `Idempotency-Key` для Resend: `<шаблон>/<id заявки>` — `apps/api/src/mail/resend-mail-sender.test.ts:31`, `apps/api/src/notifications/notifications.test.ts:79` — D-657.
3. Переноси рядків у коментарі → `<br>` після екранування — `templates.test.ts:141`.
4. `WEB_ORIGIN`: без кінцевого «/»; у production без нього API не стартує (`ConfigError`, `main.ts` — лог + exit 1) — `apps/api/src/configure-app.test.ts:18`, `:27` — D-658.
5. `template` звужено до `NotificationTemplate` з контрактів.
6. Екранування перевірено на імені, авто, назві послуги, філії й адресі — `templates.test.ts:113`.
7. Email-адреси в лозі маскуються (`o***@gmail.com`) — `apps/api/src/mail/mask-emails.test.ts:5` — D-660.

**Перевірки коло 2:** `npm run check` — зелений (api 116), `npm run build` — зелений, `npm run e2e` — **325 пройдено, 11 пропущено, 0 впало**. Попередній прогін мав 1 падіння `M1-e2e.spec.ts:388` (mobile, офлайн → онлайн): цей тест нестабільний і без змін M6 — з файлами `lib/format.ts` і `totals.ts` кола 1 він упав 1 раз із 6 запусків.
Скріншоти `docs/screenshots/M6/` оновлено.
