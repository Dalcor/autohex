# M3 «Онлайн-запис на прийом» — рев’ю коду, коло 1

Рев’юер: reviewer · гілка `module/m3-booking` (worktree `autohex-m3`) · зміни: `git diff autohex-step1...HEAD` · 2026-12-21

```
Модуль: M3 — НЕ ПРИЙНЯТО
```

Причина: одне важливе зауваження (п. 1) — крок «Перевірка» не має станів завантаження й помилки для даних філії/послуг
і в цей час показує хибну суму «безкоштовно», при цьому «Підтвердити запис» лишається активною. Решта — дрібниці.
Серверна частина (слоти, місткість, гонка, ідемпотентність, ліміти, honeypot, згода, публічна сторінка) зроблена добре.

## Перевірки

- `npm run check` — зелений (contracts 20, api 90, web 75, scripts 15 тестів; API-тести M3 — на справжньому PostgreSQL).
- `npm run build` — зелений (`/booking`, `/booking/success` статичні з Suspense; `/privacy` — динамічна).
- E2E не запускав (за дорученням: паралельно працює design-reviewer на тих самих портах). Тести e2e прочитав.
- `git grep` на секрети — чисто; у диффі немає `any`, `@ts-ignore`, `eslint-disable`, `console.log`; нових SVG/JPG немає.
- Коміти малі, з поясненням «що і навіщо».

## Критерії приймання M3

| AC       | Стан | Тест                                                                                                                                                                                |
| -------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-M3-01 | ✓    | `apps/web/e2e/flows/F-02.spec.ts:28` (успіх «AH-1», у БД `NEW`); `apps/api/src/bookings/bookings.test.ts:82`                                                                        |
| AC-M3-02 | ✓    | `apps/web/e2e/flows/F-02.spec.ts:78` (тексти під полями, фокус на «Ім’я», запиту немає); `packages/contracts/src/bookings.test.ts:53`; `apps/api/src/bookings/bookings.test.ts:129` |
| AC-M3-03 | ✓    | `apps/web/e2e/flows/F-02.spec.ts:101`; `packages/contracts/src/bookings.test.ts:22`                                                                                                 |
| AC-M3-04 | ✓    | `apps/api/src/bookings/slots.test.ts:62`; `apps/api/src/bookings/bookings.test.ts:152` (ще й CANCELLED/DONE не займають місця); `apps/web/e2e/flows/F-04.spec.ts:86`                |
| AC-M3-05 | ✓    | `apps/api/src/bookings/bookings.test.ts:166` (два одночасні → 201 + 409 з точним текстом і `fields.startsAt`, у БД 2), `:184` (п’ять одночасних → рівно 2)                          |
| AC-M3-06 | ✓    | `apps/web/e2e/flows/F-04.spec.ts:29`; `apps/web/src/lib/slots.test.ts:49`                                                                                                           |
| AC-M3-07 | ✓    | `apps/api/src/bookings/slots.test.ts:46`; `apps/api/src/bookings/bookings.test.ts:194`; `apps/web/e2e/flows/F-02.spec.ts:64`                                                        |
| AC-M3-08 | ✓    | `apps/web/e2e/flows/F-06.spec.ts:12`; `apps/api/src/bookings/slots.test.ts:57`; `apps/api/src/bookings/bookings.test.ts:201`                                                        |
| AC-M3-09 | ✓    | `apps/web/e2e/flows/M3-states.spec.ts:49`; `apps/web/src/lib/booking/booking.test.ts:41`                                                                                            |
| AC-M3-10 | ✓    | `apps/web/e2e/flows/F-02.spec.ts:48`; `apps/web/src/lib/booking/booking.test.ts:61`                                                                                                 |
| AC-M3-11 | ✓    | `apps/web/e2e/flows/F-05.spec.ts:13` (`setOffline`, текст `apiMessages.network` над кнопкою, дані на місці)                                                                         |
| AC-M3-12 | ✓    | `apps/web/e2e/flows/F-05.spec.ts:43` (dblclick → один запит), `:63` (втрачена відповідь → той самий ключ → одна заявка); `apps/api/src/bookings/bookings.test.ts:253`               |
| AC-M3-13 | ✓    | `apps/api/src/bookings/bookings.test.ts:266`                                                                                                                                        |
| AC-M3-14 | ✓    | `apps/api/src/bookings/bookings.test.ts:273` (різні формати номера — один ключ); `apps/web/e2e/flows/M3-states.spec.ts:189`                                                         |
| AC-M3-15 | ✓    | `apps/web/e2e/flows/F-02.spec.ts:169`; `apps/api/src/bookings/bookings.test.ts:304` (без телефону й email)                                                                          |
| AC-M3-16 | ✓    | `apps/web/e2e/flows/F-02.spec.ts:179`; `apps/api/src/bookings/bookings.test.ts:334`; `apps/api/src/bookings/ics.test.ts:17`                                                         |
| AC-M3-17 | ✓    | `apps/web/e2e/flows/F-02.spec.ts:28` (`expectPrimaryOnScreen` на кожному кроці, висота ≥ 48)                                                                                        |

## Пункти D-043

| Пункт                                                            | Стан | Де / тест                                                                                                                                                                            |
| ---------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Найближчий слот у герої з `GET /branches/:slug/slots` (AC-M0-09) | ✓    | `apps/web/src/components/home/hero-slots.tsx`; `apps/web/e2e/flows/F-09.spec.ts:51`, стани — `M3-states.spec.ts:269`                                                                 |
| «немає вільного часу, подзвоніть» з `tel:`                       | ✓    | `apps/web/e2e/flows/F-09.spec.ts:86`                                                                                                                                                 |
| Швидкий запис → «Дата і час» з філією й послугами (AC-M0-08)     | ✓    | `apps/web/e2e/flows/F-09.spec.ts:13`; `apps/web/src/lib/booking/booking.test.ts:10`, `:67`                                                                                           |
| Симптом → огляд + коментар (AC-M0-10)                            | ✓    | `apps/web/e2e/flows/F-09.spec.ts:117`, `:142`; `booking.test.ts:21`                                                                                                                  |
| Послуга з прайсу → майстер з обраною послугою (AC-M1-04)         | ✓    | `apps/web/e2e/flows/M1-e2e.spec.ts:248`; `F-01.spec.ts`                                                                                                                              |
| «Записатися сюди» → «Послуги» з філією (AC-M2-04)                | ✓    | `apps/web/e2e/flows/F-03.spec.ts:113`                                                                                                                                                |
| Кнопки /branches і «Філії» з часом                               | ✓    | `apps/web/src/lib/use-nearest-slots.ts`, `lib/slots.ts:60`; `F-03.spec.ts:28`, `M2-e2e.spec.ts:164`, `lib/slots.test.ts:36`                                                          |
| «Зачинено» узгоджено з днем слота (D-309)                        | ✓    | `apps/web/e2e/flows/M3-states.spec.ts:308`                                                                                                                                           |
| Швидкий запис і /privacy з API (D-313)                           | ✓    | `apps/web/src/components/home/quick-booking.tsx`, `apps/web/src/app/privacy/page.tsx`; `M3-states.spec.ts:337`, `:369`; із `site.ts` прибрано `branches`, `nearestSlots`, `DEMO_NOW` |
| Одна помилка філій на головній (D-208/D-310)                     | ✓    | `home-branches.tsx` (тихий рядок з телефоном), `hero-slots.tsx:53` (ховається), `quick-booking.tsx:89`; `M2-branches.spec.ts:173`                                                    |

D-044 (кнопка першого екрана → `/booking`, секція — `/#book`) — дотримано, `F-09.spec.ts:13`.

## Що перевірено і в порядку

- **Слоти** (`apps/api/src/bookings/slots.ts`): 30 хв від `opensAt` до `closesAt − 30`; вихідний — `isWorkingDay=false`; вікно
  «зараз + 2 год … сьогодні + 30 днів» (31 день = `MAX_SLOT_DAYS`); перетворення київського часу з DST через Intl
  (`packages/contracts/src/time.ts:151`, тест на 28.03.2027); межі доби для `groupBy` з запасом ±1 день.
- **Місткість і гонка** (`bookings.service.ts:85-150`): `SELECT … FOR UPDATE` на рядку філії, після блокування — повторна
  перевірка ключа ідемпотентності, дубля телефону і `count` активних статусів (READ COMMITTED бачить коміт попередника). Тести з
  реальною конкуренцією проходять.
- **Валідація** — одна схема `bookingDetailsSchema`/`createBookingSchema` з contracts і в RHF, і в `ZodValidationPipe`; телефон
  нормалізується до `+380XXXXXXXXX`; `consent` має бути `true`, `consentAt` зберігається.
- **Ідемпотентність** (D-308): ключ 24 год, повтор → та сама відповідь; клієнт скидає ключ на будь-яку зміну даних, тримає при повторі.
- **Ліміти** 5/год IP і 3/год телефон, ключ телефону нормалізується до guard’а; honeypot → фіктивний 201.
- **Публічні дані**: `GET /bookings/public/:token` без телефону й email; `publicToken` 32 байти; `cache-control: no-store`;
  сторінка успіху `noindex`. Тестові ендпоінти лише при `NODE_ENV=test`.
- **Точка розширення M6** (D-314): `BookingEvents.onCreated/emitCreated` після коміту, помилка слухача лише в лог, модуль експортує подію.
- **Button `loading` → `aria-disabled`**: `onClick` підміняється на `preventDefault` (не спрацьовує ні обробник, ні submit форми,
  включно з неявним submit по Enter); `disabled` лишився справжнім атрибутом; юніт-тест `button.test.tsx`. Інші місця
  (`login-form.tsx:106`, `admin-shell.tsx:145,180`, `inline-error.tsx:54`) не ламаються; Playwright `toBeDisabled()` враховує `aria-disabled`.
- Міграція `20261221194535_m3_bookings` — окрема, після `m4_auth`; модель відповідає spec, крім `history` (D-301).

## Зауваження (за пріоритетом)

1. **[важливо]** `apps/web/src/components/booking/step-review.tsx:64-149` — крок «Перевірка» бере філію й послуги з
   `useDraftData()` (`branchesQuery`, `useServices`), але не має ні скелетона, ні помилки. Після перезавантаження на
   `?step=review` (стан у sessionStorage, кеш порожній) або при збої `GET /services`/`GET /branches` екран показує порожню філію,
   порожній список послуг, «Разом **безкоштовно**» (`formatTotal([])`) і «Близько 0 хв», а «Підтвердити запис» активна —
   клієнт підтверджує запис, бачачи хибну суму. Те саме в «Ваш запис» (`draft-summary.tsx:25-29`) і в підсумку кроку «Філія».
   → Обгорнути зведення в стани за `ui-states`/spec 0.3 і M3 «Стани» («кожен крок має скелетон під свою структуру»):
   поки дані вантажаться — скелетон рядків зведення, помилка — `InlineError` з «Спробувати ще раз», кнопка підтвердження
   неактивна, доки немає даних. Додати e2e: reload на «Перевірці» + 500 на `/api/services`.
2. **[дрібниця]** `apps/web/src/lib/slots.ts:83` і `apps/api/src/bookings/slots.ts:100` — дві реалізації «найближчих вільних
   слотів» по `SlotDay[]` (code-rules: без копій утиліт), і вони вже розходяться: API, не знайшовши слотів після обраного часу,
   бере найближчі від «зараз» (`bookings.service.ts:244`), а web — ні; у цьому крайньому випадку текст 409 називає час, а
   підсвітки немає. → Одна функція в `packages/contracts` (рядки ISO на вході), з тим самим запасним варіантом.
3. **[дрібниця]** `apps/api/src/rate-limit/rate-limit.ts:35-39` — `phoneKey` не збігається з `normalizeUaPhone`: «67 123 45 67»
   (9 цифр) дає ключ `671234567`, а «067…»/«+380…» — `380671234567`, хоча схема нормалізує їх в один номер. Ліміт
   «3/год на номер» можна подвоїти зміною формату (IP-ліміт 5/год лишається). → Будувати ключ через `normalizeUaPhone` з contracts.
4. **[дрібниця]** `packages/contracts/src/bookings.ts:145` — верхня межа року рахується з `new Date().getFullYear()` (годинник
   і пояс сервера, не `Clock`/Київ): 31 грудня після 22:00 UTC у Києві вже новий рік, і межа відстає на рік. Практично не
   шкодить; за бажання — рахувати рік за `kyivDateKey(new Date())`.
5. **[дрібниця]** `apps/api/src/bookings/bookings.service.ts:245-248` — коли найближчі вільні на інший день, текст 409 читається
   важко: «…найближчі вільні: пн, 18 січня, 08:00, пн, 18 січня, 08:30.» (коми і всередині, і між варіантами). → Групувати
   за днем («пн, 18 січня: 08:00, 08:30») або розділяти «або».
6. **[дрібниця]** `apps/web/src/components/booking/step-services.tsx:122` / `lib/booking/store.ts:82` — клієнт дозволяє обрати
   більше 10 послуг; помилка «Не більше 10 послуг в одному записі» з’являється лише на «Перевірці» після 400. → Перевіряти межу
   на кроці «Послуги» (текст той самий з `bookingMessages.servicesMax`).
7. **[дрібниця]** `apps/web/src/components/booking/booking-success.tsx:108` — «Додати в календар» з атрибутом `download`: для
   невідомого/застарілого токена браузер збереже JSON-помилку як файл. Сторінка в такому разі вже показує «Запис не знайдено»,
   тож кнопки там немає — ризик лише у гонці з видаленням заявки; можна лишити.
8. **[дрібниця]** `docs/reviews/M3/builder.md` — після злиття `autohex-step1` посилання на рядки e2e зсунулися
   (`F-09.spec.ts:48/83/114/139` → `:51/:86/:117/:142`, `M3-states.spec.ts:48/188/268/307/336/368` → `:49/:189/:269/:308/:337/:369`),
   а кількість тестів у «Перевірках» — до злиття (зараз contracts 20, api 90, web 75).

## Що потрібно для повторного рев’ю

Виправити п. 1 (стани кроку «Перевірка» і підсумків, що залежать від тих самих запитів) з e2e-тестом; п. 2–8 — на розсуд білдера.
