# M3 «Онлайн-запис на прийом» — звіт білдера

Гілка `module/m3-booking` (worktree `autohex-m3`). Статус для оркестратора: **готово до рев’ю** (progress.md не редагував, D-029).

## Перевірки

- `npm run check` — зелений (після кола 2): contracts 22, api 90, web 75, scripts 15.
- `npm run build` — зелений (`/booking`, `/booking/success` — клієнтські з `Suspense`; `/privacy` тепер динамічна, бере філії з API).
- `npm run e2e` (`WEB_PORT=3103 API_PORT=4103 TEST_DATABASE_URL=…/autohex_m3_test`) — коло 2: див. розділ «Коло 2».
- Злиття: `Button` у стані `loading` — `aria-disabled` замість `disabled` (фокус не падає на body; F-10-e2e:365 падав 7 з 8 разів окремо).
- `prettier --check .` — зелений.

## Що зроблено

- **Контракти** `packages/contracts/src/bookings.ts` (схеми слотів, тіла `POST /bookings`, відповіді, публічної заявки; тексти
  помилок `bookingMessages`, `slotTakenMessage`, `slotUnavailableMessage`, `duplicateBookingMessage`; `normalizeUaPhone`/`formatUaPhone`;
  `formatBookingNumber`), час Києва в `time.ts` (`kyivDateKey`, `kyivLocalToUtc` з DST, `formatKyivDateTime`, `kyivIso` тощо).
- **БД**: `Booking`, `BookingService` (знімок назви/ціни/тривалості), `IdempotencyKey`, enum `BookingStatus`; окрема міграція
  `apps/api/prisma/migrations/20261221194535_m3_bookings`. Без `history` (D-301).
- **API** `apps/api/src/bookings/`:
  - `GET /branches/:slug/slots?from&days` — 30-хв слоти в графіку, місткість `slotCapacity`, активні статуси NEW/CONFIRMED/IN_PROGRESS,
    найраніший — зараз + 2 год, вікно — сьогодні + 30 днів (`slots.ts`, `slots.service.ts`).
  - `POST /bookings` — honeypot (фіктивний 201), `Idempotency-Key` (24 год, D-308), транзакція з `SELECT … FOR UPDATE` на філії,
    409 «Цей час щойно зайняли. Оберіть інший — найближчі вільні: 10:30, 11:00.» з `fields.startsAt`, 409 на дубль того ж телефону
    (D-302), 409 на час поза вікном/графіком (D-303), ліміти 5/год з IP і 3/год з телефону (429).
  - `GET /bookings/public/:token` (без телефону й email) і `GET /bookings/public/:token/calendar.ics` (D-312).
  - **Точка розширення для M6** — `BookingEvents.onCreated` / `emitCreated` після коміту (D-314). M3 нічого не надсилає, тож
    мок-адаптерів і нових env немає.
  - Тестові `POST`/`GET /__test__/bookings` (лише `NODE_ENV=test`, D-311; описано в `docs/setup.md`).
- **Web** — майстер `/booking` (`components/booking/*`, `lib/booking/*`):
  - 5 кроків в одному URL `?step=`, стан у sessionStorage (Zustand persist), «Ваш запис» праворуч на ≥ 1024, на мобільному
    липка нижня панель з підсумком і головною кнопкою (AC-M3-17, D-305).
  - Вхід за посиланням: `branch`, повторюваний `service`, `slot`, `symptom` перевіряються за API, майстер починає з першого
    незаповненого кроку (D-304).
  - «Філія» — радіокартки зі статусом; «Послуги» — пошук, «Не знаю, потрібна діагностика», підсумок «Обрано 2: …»;
    «Дата і час» — стрічка 14 днів (вихідні неактивні, «немає місць», «сьогодні»), «Інші дати» до +30, сітка вільних слотів,
    порожній день з кнопкою найближчої дати, після 409 — повідомлення і підсвічені найближчі (D-307);
    «Авто і контакти» — RHF + zod з контракту, телефон форматується на blur, фокус на перше поле з помилкою (D-306);
    «Перевірка» — зведення з «Змінити», «Надсилаємо…», помилка над кнопкою, той самий ключ для повтору.
  - `/booking/success?token=` — номер, дата й час, філія з «Маршрут», сума, «Додати в календар», стан майстра очищено;
    стани «завантаження», «не знайдено», «помилка з повтором».
- **D-043 на головній, /branches і /privacy:** табло «Найближчий вільний час» у герої (`home/hero-slots.tsx`), кнопки рядків філій
  з часом і днем (`lib/use-nearest-slots.ts`, D-309), «Запис за хвилину» і `/privacy` — з API (D-313), помилка філій один раз (D-310).
  Із `site.ts` прибрано `branches`, `nearestSlots`, `DEMO_NOW`.
- Знайдені e2e-перевірками і виправлені: горизонтальна прокрутка рядка філії на 360 px (кнопки переносяться, колонки 3/3/2/4 на десктопі),
  рядок помилки табла в 360 px, назва кнопки дня в стрічці з видимого тексту (axe `label-content-name-mismatch`), однакова висота днів.
- Старі e2e M0–M2 оновлено під майстер (адреса `?step=…`, кнопки з часом, D-208).

## Критерії приймання M3

| AC       | Чим перевірено                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-M3-01 | `apps/web/e2e/flows/F-02.spec.ts:28` (5 кроків → «Ви записані», `AH-1`, у БД `NEW`); `apps/api/src/bookings/bookings.test.ts:82`                                                                                    |
| AC-M3-02 | `apps/web/e2e/flows/F-02.spec.ts:28` (крок 5, рядок 78: тексти під полями, фокус на «Ім’я», запиту немає); `packages/contracts/src/bookings.test.ts:56`; `apps/api/src/bookings/bookings.test.ts:129`               |
| AC-M3-03 | `apps/web/e2e/flows/F-02.spec.ts:28` (рядок 101, blur → «+380 67 123 45 67»); `packages/contracts/src/bookings.test.ts:25`                                                                                          |
| AC-M3-04 | `apps/api/src/bookings/slots.test.ts:61`; `apps/api/src/bookings/bookings.test.ts:152`; `apps/web/e2e/flows/F-04.spec.ts:93`                                                                                        |
| AC-M3-05 | `apps/api/src/bookings/bookings.test.ts:166` (два одночасні → 201 і 409, у БД 2), `:184` (п’ять одночасних → 2); `packages/contracts/src/bookings.test.ts:115`                                                      |
| AC-M3-06 | `apps/web/e2e/flows/F-04.spec.ts:28` (409 → «Дата і час», 10:00 немає, підсвічені 10:30 і 11:00, дані збережені, 10:30 → успіх); `apps/web/src/lib/slots.test.ts:48`, `packages/contracts/src/bookings.test.ts:128` |
| AC-M3-07 | `apps/api/src/bookings/slots.test.ts:45`; `apps/api/src/bookings/bookings.test.ts:194`; `apps/web/e2e/flows/F-02.spec.ts:28` (перший слот сьогодні 11:30)                                                           |
| AC-M3-08 | `apps/web/e2e/flows/F-06.spec.ts:12` (неділя disabled з «вихідний»); `apps/api/src/bookings/slots.test.ts:56`; `apps/api/src/bookings/bookings.test.ts:201`                                                         |
| AC-M3-09 | `apps/web/e2e/flows/M3-states.spec.ts:49` («Дата і час», «Назад» → «Послуги» з відміченою); `apps/web/src/lib/booking/booking.test.ts:41`                                                                           |
| AC-M3-10 | `apps/web/e2e/flows/F-02.spec.ts:28` (панель «Обрано 2: від 1 150 ₴, близько 1 год 15 хв»); `apps/web/src/lib/booking/booking.test.ts:61`                                                                           |
| AC-M3-11 | `apps/web/e2e/flows/F-05.spec.ts:13` (`context.setOffline`, текст над кнопкою, без кодів, дані на місці)                                                                                                            |
| AC-M3-12 | `apps/web/e2e/flows/F-05.spec.ts:43` (dblclick → один запит, одна заявка), `:63` (втрачена відповідь, повтор з тим самим ключем → одна заявка), `:13`; `apps/api/src/bookings/bookings.test.ts:253`                 |
| AC-M3-13 | `apps/api/src/bookings/bookings.test.ts:266` (лише API: поле приховане від людей, у браузері його не заповнити)                                                                                                     |
| AC-M3-14 | `apps/api/src/bookings/bookings.test.ts:273`; у майстрі текст 429 над кнопкою — `apps/web/e2e/flows/M3-states.spec.ts:189`                                                                                          |
| AC-M3-15 | `apps/web/e2e/flows/F-02.spec.ts:28` (рядок 169: перезавантаження — дані з API, sessionStorage порожній); `apps/api/src/bookings/bookings.test.ts:304`                                                              |
| AC-M3-16 | `apps/web/e2e/flows/F-02.spec.ts:179` (завантаження `autohex-AH-1.ics` з датою, часом, адресою); `apps/api/src/bookings/bookings.test.ts:334`; `apps/api/src/bookings/ics.test.ts:17`                               |
| AC-M3-17 | `apps/web/e2e/flows/F-02.spec.ts:28` (`expectPrimaryOnScreen` на кожному кроці: у вікні без прокрутки, висота ≥ 48)                                                                                                 |

## Пункти D-043

| Пункт                                                            | Чим перевірено                                                                                                                                                                       |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Найближчий слот у герої з `GET /branches/:slug/slots` (AC-M0-09) | `apps/web/e2e/flows/F-09.spec.ts:51` (усі 3 філії, клік → «Послуги» з філією і часом); `apps/web/src/lib/slots.test.ts:28`; стани табла — `apps/web/e2e/flows/M3-states.spec.ts:269` |
| «немає вільного часу, подзвоніть» з `tel:`                       | `apps/web/e2e/flows/F-09.spec.ts:86`                                                                                                                                                 |
| Швидкий запис → «Дата і час» з філією й послугами (AC-M0-08)     | `apps/web/e2e/flows/F-09.spec.ts:13`; `apps/web/e2e/design-probe.spec.ts:56`; `apps/web/src/lib/booking/booking.test.ts:10`, `:67`                                                   |
| Симптом → огляд і коментар (AC-M0-10)                            | `apps/web/e2e/flows/F-09.spec.ts:117`, `:142`; `apps/web/src/lib/booking/booking.test.ts:21`                                                                                         |
| Послуга з прайсу → майстер з обраною послугою (AC-M1-04)         | `apps/web/e2e/flows/M1-e2e.spec.ts:248` (усі 20); `apps/web/e2e/flows/F-01.spec.ts:21` (крок 5 F-01: «Обрано 1: 900 ₴»)                                                              |
| «Записатися сюди» → «Послуги» з обраною філією (AC-M2-04)        | `apps/web/e2e/flows/F-03.spec.ts:113` (до успіху з оглядом «безкоштовно»)                                                                                                            |
| Кнопки /branches і «Філії» з часом «Записатися на 11:30»         | `apps/web/e2e/flows/F-03.spec.ts:28`; `apps/web/e2e/flows/M2-e2e.spec.ts:164`; `apps/web/src/lib/slots.test.ts:35`                                                                   |
| «Зачинено» узгоджене з днем слота                                | `apps/web/e2e/flows/M3-states.spec.ts:308` (ср 19:30: «Зачинено, відкриється завтра о 08:00» + «Записатися на завтра, 08:00»)                                                        |
| Швидкий запис і /privacy з API                                   | `apps/web/e2e/flows/M3-states.spec.ts:337`, `:369`                                                                                                                                   |
| Помилка філій на головній один раз (D-208)                       | `apps/web/e2e/flows/M2-branches.spec.ts:173` (одна `alert` у `main`, секція — телефон, табло сховане, швидкий запис — тихий рядок)                                                   |
| `/booking` у F-08 (axe, прокрутка, зони ≥ 48)                    | `apps/web/e2e/flows/F-08.spec.ts` (`PUBLIC_PAGES`), `:83` (кожен крок і сторінка успіху)                                                                                             |

## Скріншоти

`docs/screenshots/M3/` (mobile 360×740 — вікно з липкою панеллю, desktop 1440×900 — уся сторінка):
кроки — `F-02-booking-{branch,services,slots,errors,details,review,sending,success}`, `F-01-booking-service-chosen`,
`F-03-booking-services`, `F-09-booking-time`; завантаження — `booking-loading`, `booking-slots-loading`, `booking-success-loading`,
`home-hero-slots-loading`; порожній — `F-06-booking-day-full`, `F-06-booking-other-dates`, `F-09-hero-slots-call`;
помилки — `booking-branches-error`, `booking-slots-error`, `booking-success-error`, `booking-success-not-found`, `F-05-booking-offline`,
`home-hero-slots-error`, `home-error-full`, `F-03-branches-no-time`; конфлікт — `F-04-booking-conflict`, `booking-link-slot-taken`;
успіх — `F-02-booking-success`; головна і філії — `F-09-hero-slots`, `F-09-home-quick-booking`, `F-03-branches`, `branches-evening`.
Скріншоти M0–M2, що змінились (табло, кнопки з часом), перезняті тими самими тестами.

## Рішення

D-300…D-314 у `docs/decisions.md` (слоти одним запитом на 31 день, без `history`, «номер запису», 409 на недоступний час,
вхід за посиланням, /booking без підвалу, порядок полів і рік, підсвітка найближчих, ідемпотентність і ліміти, кнопка філії з днем,
тихі помилки на головній, тестові ендпоінти, `.ics` з API, філії з API, точка розширення M6).

## Свідомо не зроблено

- **Листи** (F-02 крок 9) — M6; є подія `BookingEvents.onCreated` (D-314).
- **F-02 кроки 12–13** (заявка в адмінці) — M4/M5, у гілці їх немає.
- F-09 крок 1 узгоджено в D-044: кнопка першого екрана веде на `/booking`, секція — через `/#book`
  (`apps/web/e2e/flows/F-09.spec.ts:13`).
- Dev-базу `autohex_m3` мігровано, але не засіджено (`npm run db:seed` при потребі).

## Коло 2

Зауваження `reviewer-r1.md` і `design-r1.md` (обидва звіти закомічено поруч).

**Перевірки:** `npm run check` — contracts 22, api 90, web 75, scripts 15; `npm run build` — зелений; `db:reset:test` — зелений;
`npm run e2e` (порти 3103/4103, `autohex_m3_test`) — **329 пройдено, 11 пропущено** (сценарії однієї ширини), 0 впало. Скриншоти `docs/screenshots/M3/` перезняті.

| Зауваження           | Що зроблено                                                                                                                                                                                                                                                                      | Тест                                                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| reviewer 1 (важливо) | «Перевірка»: скелетон зведення, поки вантажаться філія і послуги; збій — `InlineError` з повтором; немає обраного — «Змініть вибір»; «Підтвердити запис» неактивна; у панелі — «Разом від …». «Ваш запис» і підсумок кроку «Філія» — скелетон/помилка, без «безкоштовно» (D-316) | `apps/web/e2e/flows/M3-states.spec.ts:384` (reload на `?step=review`, скелетон, 500 → помилка, кнопка не відправляє, повтор → зведення) |
| design 1 (важливо)   | «Інші дати» на < sm — на всю ширину, клітинка-зона ≥ 48×48, видимий квадрат 40 px                                                                                                                                                                                                | `apps/web/e2e/flows/F-06.spec.ts:45` (`findSmallTapTargets` і розмір клітинки після відкриття календаря)                                |
| design 2 (важливо)   | На `/booking*` у шапці немає жовтої «Записатися»; у підвалі сторінки успіху — контурна (D-315)                                                                                                                                                                                   | `apps/web/e2e/flows/M3-states.spec.ts:423` (один жовтий акцент на «Запис не знайдено»)                                                  |
| design 3 (важливо)   | Найближчі вільні — рамкою без заливки; у повідомленні кнопки «Обрати 10:30», «Обрати 11:00» (D-317)                                                                                                                                                                              | `apps/web/e2e/flows/F-04.spec.ts:28` (кнопки в першому екрані, вибір кнопкою → успіх)                                                   |
| design 4 (важливо)   | Рядок «Час не завантажився. Оновити»: колонка району `w-24`, текст `min-w-0 break-words`, «Оновити» `shrink-0`; прокрутку перевіряє тест на 360 і 1440                                                                                                                           | `apps/web/e2e/flows/M3-states.spec.ts:269` (`expectHumanError` → `expectNoHorizontalScroll`)                                            |
| design 5             | «Адміністратор зателефонує…» — одразу під номером запису                                                                                                                                                                                                                         | `apps/web/e2e/flows/F-02.spec.ts:28`                                                                                                    |
| design 6             | Помилка кроку: «Далі» неактивна, «або зателефонуйте …» (D-318)                                                                                                                                                                                                                   | `apps/web/e2e/flows/M3-states.spec.ts:456`                                                                                              |
| design 7             | «Змінити» в рядку заголовка блоку на мобільному; «Разом від …» у панелі «Перевірки» (D-320)                                                                                                                                                                                      | `apps/web/e2e/flows/M3-states.spec.ts:384`                                                                                              |
| design 8             | На lg — без шкали з 5 відрізків; на «Перевірці» бічної панелі немає (D-320)                                                                                                                                                                                                      | скриншоти `F-02-booking-review-desktop`                                                                                                 |
| design 9             | Огляд лише в рамці «Не знаю, потрібна діагностика»; коментар `WizardBar` узгоджено (липка на всіх ширинах) (D-321)                                                                                                                                                               | `apps/web/e2e/flows/F-03.spec.ts:113`, `F-09.spec.ts:117`                                                                               |
| design 10            | Ціни й «Разом» у зведенні та на успіху — без `tabular`                                                                                                                                                                                                                           | скриншоти `F-02-booking-review-*`, `F-02-booking-success-*`                                                                             |
| design 11            | Дні в стрічці — однакової висоти                                                                                                                                                                                                                                                 | скриншот `F-06-booking-day-full-*`                                                                                                      |
| design 12            | /branches: «Найближчий вільний час видно на кнопці запису.»                                                                                                                                                                                                                      | скриншот `F-03-branches-*`                                                                                                              |
| reviewer 2, 5        | Одна `nearestFreeSlots` і `formatNearestSlots` у contracts для API і web; текст 409 «пн, 18 січня: 08:00, 08:30» (D-317)                                                                                                                                                         | `packages/contracts/src/bookings.test.ts:128`; `apps/api/src/bookings/bookings.test.ts` (409 поза розкладом)                            |
| reviewer 3, 4        | `phoneKey` через `normalizeUaPhone`; межа року — за Києвом (D-323)                                                                                                                                                                                                               | `apps/api/src/rate-limit/rate-limit.test.ts` (`67 333 33 33`)                                                                           |
| reviewer 6           | Ліміт 10 послуг на кроці «Послуги» (`MAX_BOOKING_SERVICES`) (D-321)                                                                                                                                                                                                              | `apps/web/e2e/flows/M3-states.spec.ts:437`                                                                                              |
| reviewer 7           | «Додати в календар» без `download` (D-322)                                                                                                                                                                                                                                       | `apps/web/e2e/flows/F-02.spec.ts:179`                                                                                                   |
| reviewer 8           | Номери рядків у таблицях вище оновлено                                                                                                                                                                                                                                           | —                                                                                                                                       |

## Коло 2b

Дрібниці з `reviewer-r2.md` і `design-r2.md` (обидва рев’юери прийняли модуль; звіти закомічено поруч).

**Перевірки:** `npm run check` — contracts 22, api 90, web 78, scripts 15; `npm run build` — зелений; `db:reset:test` — зелений;
`npm run e2e` — **330 пройдено, 12 пропущено** (сценарії однієї ширини), 0 впало. Змінені скриншоти перезняті.

| Зауваження | Що зроблено                                                                                             | Тест                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| design 1   | Сітка героя — `grid-cols-1`: колонка не ширшає від рядка «Час не завантажився. Оновити»                 | `apps/web/e2e/flows/M3-states.spec.ts:269` (позиція «Записатися на ремонт» однакова до і після помилки) |
| design 2   | «Разом від …» у панелі «Перевірки» — лише до lg (на десктопі сума вже в таблиці)                        | скриншот `F-02-booking-review-desktop`                                                                  |
| design 3   | Знімки кроків майстра на десктопі — вікно 1440×900, без липких елементів посередині кадру               | `apps/web/e2e/helpers/booking.ts` (`bookingShot`)                                                       |
| design 4   | Плитка дня — вміст від верху (`justify-start`), підпис у два рядки не зсуває день і число               | скриншот `F-06-booking-day-full-mobile`                                                                 |
| design 5   | Неактивна головна кнопка — тло `line`, текст `ink-muted`, без прозорості                                | скриншот `booking-slots-error-*`                                                                        |
| reviewer 1 | Тест телефону — Позняки (`044 334 12 91`), загального номера в помилці немає                            | `apps/web/e2e/flows/M3-states.spec.ts:460`                                                              |
| reviewer 2 | Невдалий фоновий перезапит з уже показаними даними — стан `ok`, зведення лишається                      | `apps/web/src/components/booking/use-draft-data.test.ts`                                                |
| reviewer 3 | «Ваш запис»: «Частини обраних послуг уже немає. Змініть вибір.» / «Цієї філії вже немає. Оберіть іншу.» | `apps/web/e2e/flows/M3-states.spec.ts:478`                                                              |

Також: у `F-10-e2e.spec.ts` (M4) `seriousAxe` чекає 250 мс — під навантаженням axe ловив проміжний колір переходу hover
на кнопці «Спробувати ще раз» (#a9abaa на #5f6163); окремо тест проходив 8 із 8.

## Коло 3

Зауваження з `e2e-r1.md` (коміти тестера 4d9c4f0, f97af4f). Рішення — D-324…D-327.

**Перевірки:** `npm run check` — contracts 22, api 90, web 78, scripts 15; `npm run build` — зелений; `db:reset:test` — зелений;
`npm run e2e` (dev) — **378 пройдено, 12 пропущено**, 0 впало. Файли `M3-e2e.spec.ts` і `M3-states.spec.ts` на production-збірці
(`next build` з `API_PORT=4103` + `next start`, mobile і desktop) — **89 пройдено, 1 пропущено**, 0 впало. Змінені скриншоти перезняті.

| Зауваження | Що зроблено                                                                                                                                              | Тест                                                                                |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1 (блокер) | Кроки — `goToStep` (history `pushState`/`replaceState`) і `StepLink` замість `router.push`/`next/link`; без мережі крок відкривається, дані — з повтором | `apps/web/e2e/flows/M3-e2e.spec.ts:687`, `apps/web/e2e/flows/M3-states.spec.ts:509` |
| 2          | Після «Інша» фокус у «Яка марка» (`onCloseAutoFocus` у `Select`)                                                                                         | `apps/web/e2e/flows/M3-e2e.spec.ts:390`                                             |
| 3          | Немає часу на 30 днів — «Далі» неактивна, «Інші дати» сховано                                                                                            | `apps/web/e2e/flows/M3-e2e.spec.ts:569`                                             |
| 4          | `wrap-anywhere` у значеннях «Перевірки» і «Ваш запис»                                                                                                    | `apps/web/e2e/flows/M3-states.spec.ts:544`                                          |

Примітка до production-прогону: rewrite `/api/*` фіксується під час `next build`, тож збирати треба з тим самим `API_PORT`, що й у тестах.
