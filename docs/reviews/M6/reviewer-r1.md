# M6 «Сповіщення» — рев’ю коду, коло 1

Модуль: M6 — ПРИЙНЯТО

Перевірено: `git diff module/m3-booking...HEAD` (без скриншотів), spec M6 і 0.4, user-flows F-02 крок 9, D-314, D-607, D-650…D-656.
`npm run check` — зелений (api 110, web 75, scripts 15, contracts — усе пройдено); `npm run build` — зелений. E2E не запускав (за дорученням).

## AC

- AC-M6-01 ✓ — `apps/api/src/notifications/notifications.test.ts:79` (POST /bookings → лист у MockMailSender на `obolon@autohex.local`, тема з номером, рядок журналу SENT), `apps/api/src/notifications/templates.test.ts:52`, `apps/web/e2e/flows/F-02.spec.ts:169`, `apps/web/e2e/flows/M6-notifications.spec.ts:32`.
- AC-M6-02 ✓ — `notifications.test.ts:102` (з email — 2 листи, без — лише філії, перевірено після паузи), `templates.test.ts:68`, `:85`, `M6-notifications.spec.ts:32`.
- AC-M6-03 ✓ — `notifications.test.ts:127` (201 + номер, Booking збережено, NotificationLog FAILED з error), `:143`, `:154`; у браузері — `M6-notifications.spec.ts:73` (сторінка успіху, без техслів, журнал FAILED).
- AC-M6-04 ✓ — `apps/api/src/mail/mail-config.test.ts:14` (дослівний текст), `:57` (NestFactory.create з тими ж параметрами, що в main.ts, падає з MailConfigError; рядок логу «API не запущено: MAIL_PROVIDER=real потребує RESEND_API_KEY»); `main.ts:18-21` — лог + exit 1.

## Що перевірено особливо

- Збій пошти не ламає і не сповільнює запис: `BookingsService` викликає `void this.events.emitCreated(...)` після коміту (bookings.service.ts:154), `BookingEvents` ловить помилку слухача, `deliver` ніколи не кидає (помилки `send` і БД перехоплені). Replay ідемпотентного ключа і honeypot листів не викликають (є тест `:185`).
- Повтори: перша спроба + 3 повтори 1/5/30 с (D-650), один рядок журналу на лист, FAILED → SENT при вдалому повторі (D-651); скасування при reset/зупинці; таймери `unref`.
- Mock у production: незаданий або `mock` при `NODE_ENV=production` зупиняє старт; невідоме значення — теж; `render.yaml` має `NODE_ENV=production`, `MAIL_PROVIDER=real`, ключі `sync: false` (D-607, D-652).
- Ключ не логується: помилка Resend містить лише статус і до 300 символів тіла відповіді; заголовків у повідомленнях немає. Секретів у diff немає; `console.log`, `any`, `@ts-ignore`, `eslint-disable` — немає.
- XSS/ін’єкції: усі дані клієнта в HTML проходять `escapeHtml` (ім’я, email, авто, коментар, назви послуг, href); у темах листів даних клієнта немає (лише номер, філія, дата) — ін’єкції в заголовки неможливі; Resend отримує JSON.
- Посилання в адмінку: `resolveWebOrigin()` → `WEB_ORIGIN` у production, маршрут `/admin/bookings/:id` відповідає spec M5.
- D-656 відповідає spec: spec M6 і user-flows описують лише листи про нову заявку (F-02 крок 9, F-23 — це M10); листів про зміну статусу ніде не вимагається, ідея винесена в `docs/ideas.md`.
- Дублі: `formatUAH`/`formatDuration` перенесено в contracts без копій (D-653); схеми тестових ендпоінтів — у `packages/contracts/src/notifications.ts`.

## Зауваження (за пріоритетом)

1. [дрібниця] `apps/api/src/notifications/templates.ts:65-67` — `servicePrice` повторює `formatServicePrice` з `apps/web/src/lib/format.ts:10-13` (та сама логіка «0 → безкоштовно, FROM → від»). → Перенести `formatServicePrice` у `packages/contracts/src/format.ts` поруч із `formatUAH` (як D-653) і використати в обох місцях (code-rules: жодних копій утиліт).
2. [дрібниця] `apps/api/src/mail/resend-mail-sender.ts:19-33` — повтор після таймауту 10 с (Resend міг уже прийняти лист) надішле дубль. → Передавати заголовок `Idempotency-Key` (напр. `${template}:${bookingId}`), який Resend підтримує для `POST /emails`; тоді повтори D-650 безпечні.
3. [дрібниця] `apps/api/src/notifications/templates.ts:173` — багаторядковий коментар клієнта в HTML злипається в один рядок. → `white-space:pre-line` для комірки коментаря (або заміна `\n` на `<br>` після екранування).
4. [дрібниця] `apps/api/src/notifications/notifications.service.ts:55` / `apps/api/src/configure-app.ts:15-18` — без `WEB_ORIGIN` у production посилання в листах тихо ведуть на `http://localhost:3000`; кінцевий `/` у `WEB_ORIGIN` дасть `//admin/...`. На практиці без `WEB_ORIGIN` впаде і CSRF-перевірка, тож проблему помітять, але в дусі D-607 краще: у `NODE_ENV=production` без `WEB_ORIGIN` — зупинка старту, і `replace(/\/+$/, '')`.
5. [дрібниця] `apps/api/src/notifications/notifications.service.ts:69` — `template: string` замість типу `NotificationTemplate` з контрактів (є в `packages/contracts/src/notifications.ts`). → Звузити тип, щоб у журнал не потрапила довільна назва.
6. [дрібниця] `apps/api/src/notifications/templates.test.ts:89-101` — екранування перевірено лише на коментарі. → Додати в тест ім’я/авто з `<`/`"` (напр. `customerName: '<b>"Олена"</b>'`), щоб регресія в будь-якому полі ловилась.
7. [дрібниця] `apps/api/src/mail/mock-mail-sender.ts:30` і warn у `notifications.service.ts:91,94` — у лог можуть потрапляти email-адреси (mock пише `to`; текст відповіді Resend при 422 часто містить адресу). Mock у production не стартує, тож ризик малий; для real — обрізати/маскувати адресу у warn, якщо логи Render доступні ширшому колу.
