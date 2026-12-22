# X1 — інтеграційні правки, reviewer, коло 1

Дата: 2026-12-22 · гілка `module/e2e-integration` · diff `autohex-step1...HEAD` (6 комітів).

**Модуль: X1 — ПРИЙНЯТО**

## Перевірки

- `npm run check` — зелений (contracts 15, api 134, web 99 тестів; typecheck, lint).
- `npm run build` — зелений.
- У diff немає `any`, `@ts-ignore`, `eslint-disable`, `console.log`, секретів.

## D-090 `refetchOnReconnect: true`

- Перевірено в `@tanstack/query-core` 5.108.9: `defaultQueryOptions` ставить `refetchOnReconnect = networkMode !== 'always'`,
  тож без явного `true` подія `online` справді нічого не перезапитувала — діагноз e2e-r1 і білдера правильний.
- `Query.onOnline` перезапитує лише через `observer.shouldFetchOnReconnect()` = `enabled && !static && isStale`: запити з помилкою
  (без `dataUpdatedAt`) і застарілі. Мутації цим шляхом не йдуть; `resumePausedMutations` за `networkMode: 'always'` нічого не
  відновлює (мутації не стають на паузу), `mutations.retry: 0` без змін. Отже **дублікатів заявок не буде**: AC-M3-11/12
  (`F-05.spec.ts:13`, `:43`, `:63`, `bookings.test.ts:255`) не зачеплені, `StepReview` тримає помилку в локальному `useState`
  і Idempotency-Key — у чернетці.
- Стани помилки: до відновлення мережі все як раніше — `QueryView`/AC-M0-03 не змінювались (`F-07.spec.ts:11`, `:43`,
  `query-view.test.tsx:43`). Нотатка адміністратора ініціалізується один раз (`admin-note.tsx:44`), тож перезапит картки після
  `online` не затирає введений текст.
- Тести не послаблені: кожен із 6 змінених офлайн-сценаріїв (M0 `:74–78`, M2 `:318–321`, `:348–350`, `:385–386`,
  M3 `:701–702`, M5 `:495–496`) і далі перевіряє людський текст `apiMessages.network` / `expectHumanError` до відновлення мережі;
  у M0, M1, M2 кнопку повтору й далі натискають у офлайні. Шлях «кнопка повтору → дані» лишився покритим у `F-07.spec.ts`,
  `M3-states.spec.ts:156/179/261/421`, `M5-states.spec.ts:71/134/184`, `M2-branches.spec.ts`. Прибрано лише натискання, яке після
  D-090 стало гонкою з автоповтором.

## D-091 `createdAt: now`

- `bookings.service.ts:121` — той самий `Clock.now()`, що й `consentAt`, перевірки слотів і ключ ідемпотентності; у production —
  `new Date()`, поведінка не змінюється. Інших залежностей від `Booking.createdAt` у API немає, крім сортування списку
  (`-createdAt` має тай-брейк `number desc`, `admin-bookings.service.ts:44`) і синтетичного запису «Створено клієнтом» (D-501),
  який завжди йде першим — однакові мітки часу в тестах порядок не ламають.
- Тести: `bookings.test.ts:111` (AC-M3-01, `createdAt` = тестове «зараз») і `admin-bookings.test.ts:244` (AC-M5-05, справжній
  `POST /bookings` → список, картка, історія `[NEW, CONFIRMED]` з тим самим «зараз»). Обидва перевіряють саме «тоді».

## X1-cross.spec.ts

- Таблиця `ACTIONS` і `BADGE_TONE` (`X1-cross.spec.ts:75–90`) записана вручну зі spec.md M5 «Статуси і переходи», а не імпортована з
  `bookingStatusTransitions` — тобто справді звіряє реалізацію зі специфікацією, а не код сам із собою. Підписи — з контрактів, і це
  нормально (їх уже звіряє контракт-тест).
- Дозволені переходи через UI: NEW→CONFIRMED→IN_PROGRESS→DONE і NEW→CANCELLED; на кожному статусі — бейдж, тон, лише дозволені
  кнопки, тексти кінцевих статусів, тост, історія з ім’ям адміністратора. Заборонені через API → 409 `CONFLICT` з людським текстом:
  6 пар (NEW→IN_PROGRESS, NEW→DONE, CONFIRMED→DONE, IN_PROGRESS→CONFIRMED, DONE→CANCELLED, CANCELLED→CONFIRMED). Повна матриця
  5×5 — у юніт-тесті контрактів (`packages/contracts/src/admin-bookings.test.ts:13`, `:22`).
- AC-M3-04 (слот зайнятий за NEW+NEW і за IN_PROGRESS+NEW), AC-M5-07 (скасування звільняє слот), AC-M5-02 (поява без
  перезавантаження через `clock.fastForward`), AC-M6-01/02 — перевірені на реальній БД без моків.

## Зауваження (за пріоритетом)

1. [дрібниця] `apps/web/e2e/flows/F-05.spec.ts:37–40` — після `setOffline(false)` тест одразу натискає «Підтвердити запис».
   Саме D-090 зробив цей момент чутливим, тож варто явно зафіксувати, що після відновлення мережі **без** натискання заявка не
   створюється, а текст помилки лишається: `await expect(bar.getByRole('alert')).toHaveText(apiMessages.network)` і
   `expect(await dbBookings(request)).toHaveLength(0)` перед кліком (AC-M3-11/12, D-090).
2. [дрібниця] `apps/web/e2e/flows/X1-cross.spec.ts:428–482` — CONFIRMED→CANCELLED і IN_PROGRESS→CANCELLED наскрізно не
   виконуються (лише наявність кнопки «Скасувати»), а звільнення слота перевірено тільки для скасування з NEW. Варто додати
   хоча б одне скасування з CONFIRMED/IN_PROGRESS з перевіркою `thursday10` (spec M5 «Статуси і переходи», AC-M5-07).
3. [дрібниця] `apps/web/e2e/flows/X1-cross.spec.ts:261` — у назві тесту лише ID flow (F-02, F-13 …), а AC, які він перевіряє
   (AC-M3-04, AC-M5-02, AC-M5-05/06/07, AC-M6-01/02), є тільки в коментарях; скіл code-rules вимагає ID AC у назві тесту.
4. [дрібниця] `apps/web/src/components/ui/fields.test.tsx:70` — тест перевіряє лише підсумкову опцію, не поведінку (подія
   `online` → перезапит запиту з помилкою, мутація не повторюється). Поведінку покриває e2e; юніт з `onlineManager.setOnline`
   був би дешевшим захистом від регресії при оновленні TanStack.
5. [дрібниця] Коміт `b02809c` вмикає автоповтор, а 6 e2e-тестів виправлено лише в `09720e4` — між ними e2e червоні; фікс і
   правка тестів, яку він вимагає, мали б бути одним комітом.
6. [дрібниця] `docs/decisions.md` — diff на 324 рядки через перевирівнювання всієї таблиці, змістовних змін — 2 рядки (D-090,
   D-091); такий шум ускладнює рев’ю й злиття (`git diff -w` показує 3+/1-).
