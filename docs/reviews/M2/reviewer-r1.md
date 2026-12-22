# M2 «Філії» — рев’ю коду, коло 1

Гілка `module/m2-branches`, коміти `89ee7b9…c045d81` (5 комітів, у кожному тіло «Навіщо: …»).
Еталон: docs/spec.md (0, M0 AC-M0-11, M2), docs/user-flows.md F-03, docs/decisions.md D-200…D-207, CLAUDE.md, скіл code-rules.

```
Модуль: M2 — ПРИЙНЯТО
```

## Перевірки

- `npm run check` — зелений (exit 0): contracts 3, api 37, web 39, scripts 4 тестів.
- `npm run build` — зелений (exit 0); `/` і `/branches` — динамічні (ƒ), решта без змін.
- E2E не запускав (за дорученням; паралельно працює design-reviewer). Код e2e прочитано.
- У диффі немає `any`, `@ts-ignore`, `eslint-disable`, `console.log`; grep секретів — порожньо.

## AC

| AC       | Результат                                                                                                                                     | Тест                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| AC-M2-01 | ✓ 3 філії, адреса, телефон, статус у браузері; API без `email`/`slotCapacity`, фільтр `isActive`                                              | `apps/web/e2e/flows/F-03.spec.ts:15`, `apps/api/src/branches/branches.test.ts:51`                  |
| AC-M2-02 | ✓ середа 19:30 → `isOpenNow=false`, «Зачинено, відкриється завтра о 08:00» — функція, API (Clock + `x-test-now`), сторінка і підвал           | `apps/api/src/branches/branch-status.test.ts:21`, `branches.test.ts:72`, `F-03.spec.ts:94`, `:115` |
| AC-M2-03 | ✓ `href="tel:+380…"` у кожному рядку                                                                                                          | `F-03.spec.ts:58`, `apps/web/src/lib/branches.test.ts:37`                                          |
| AC-M2-04 | ✓ частково: клік «Записатися сюди» у Позняках → `/booking?branch=pozniaky`. «Філія вже обрана» — свідомо в M3 (майстра ще немає)              | `F-03.spec.ts:87`                                                                                  |
| AC-M2-05 | ✓ 404 `{ code: 'NOT_FOUND', message: 'Такої філії немає' }`, тіло рівно таке; також через rewrite `/api`                                      | `branches.test.ts:96`, `F-03.spec.ts:129`                                                          |
| AC-M0-11 | ✓ N і райони з `GET /branches` (перевірено й на 2 філіях через перехоплення), посилання на Google Maps за координатами, `_blank`, висота ≥ 48 | `apps/web/e2e/flows/M2-branches.spec.ts:124`, `:151`                                               |
| AC-M0-09 | — свідомо перенесено в M3 (слоти); табло лишається на демо-слотах `site.ts`                                                                   | —                                                                                                  |

Відповідність spec: модель `Branch`/`BranchHours` збігається з spec (без `bookings` — D-203, обґрунтовано);
сид — 3 філії з графіками з таблиці spec (адреса без міста — D-201); формат відповіді й варіанти `todayLabel` — як у spec;
`Europe/Kyiv` через `Intl`, «зараз» з `Clock`; інтервал `[opensAt, closesAt)` — D-205; UI `/branches`: назва, статус,
адреса, `tel:`, «Записатися сюди», «Маршрут» (`maps/dir/?api=1&destination=lat,lng`), графік у Radix Collapsible.
Стани: скелетон 3 рядків (`loading.tsx` + `QueryView`), порожній «Філії скоро з’являться.» з дією, інлайн-помилка з повтором
(і для мережі) — на `/branches`, у героях, секції й підвалі; e2e `M2-branches.spec.ts:45`, `:66`, `:82`, `:108`, `:165`.
Невдалий серверний prefetch не ламає сторінку (помилковий запит не дегідрується, браузер повторює) — перевірено кодом `lib/prefetch.ts`.

## Зауваження (за пріоритетом)

Блокерів і важливих немає.

1. [дрібне] `apps/api/src/branches/branches.service.ts:24-34` — тип `BranchRow` вручну повторює результат Prisma-`select`
   (code-rules: «Типи з Prisma — не дублювати вручну»). → `type BranchRow = Prisma.BranchGetPayload<{ select: typeof select }>`.
2. [дрібне] Дубль логіки часу між API і web: `apps/api/src/branches/branch-status.ts:7-28` (`kyivClock`, `ISO_WEEKDAY`, `WEEKDAY_SHORT`)
   і `apps/web/src/lib/branches.ts:34,86-93` (`SHORT`, `kyivWeekday` з власним `'Europe/Kyiv'`). → винести `kyivWeekday`/короткі назви днів
   у `packages/contracts` (або спільний util), щоб M3 (слоти, «пн, 12 січня, 09:30») не створював третю копію.
3. [дрібне] `apps/web/src/lib/branches.ts:94` — `export type { Branch };` ніде не використовується; `WEEKDAY_NAMES` (`:35`) експортується,
   але потрібен лише всередині файлу. → прибрати мертвий реекспорт і зайвий `export`.
4. [дрібне] `apps/web/src/components/branches/branch-row.tsx:34` — «сьогодні» в графіку береться з годинника браузера (`new Date()`),
   а `todayLabel` — з годинника API. Біля опівночі або з неправильним годинником пристрою виділений день і статус можуть розійтися.
   → брати день з даних API (наприклад, `todayWeekday` у відповіді) або хоча б задокументувати в D-205.
5. [дрібне] `apps/web/src/components/site/footer-branches.tsx:39` — текст «Не вдалося завантажити телефони філій. Спробуйте ще раз.»
   і порожній стан «Філії скоро з’являться.» (`:50`) — літерали, тоді як поруч є `BRANCHES_LOAD_ERROR`/`BRANCHES_EMPTY` у `lib/branches.ts`.
   → тримати тексти блоків філій в одному місці.
6. [дрібне] `apps/api/src/branches/branches.test.ts:28-35` — фейковий `findFirst` ігнорує `isActive`, тож поведінку «вимкнена філія → 404»
   (D-202) і фільтр для `getBySlug` не перевірено. → тест: `findFirst` викликано з `where: { slug, isActive: true }`.
7. [дрібне] `apps/web/src/lib/site.ts:38-44` — назви й адреси філій для `/privacy` і швидкого запису лишаються статичною копією сиду (D-206).
   Коли власник замінить демо-адреси в БД, `/privacy` показуватиме старі. → у M3 (швидкий запис) і для `/privacy` перейти на `GET /branches`;
   додати це в план M3, щоб не загубилось.
8. [дрібне] `apps/web/src/components/branches/branch-row.tsx`, `footer-branches.tsx`, `hero-branches.tsx` — клас посилання
   «на темному» (`inline-flex min-h-12 … underline decoration-paper/40 …`) і рядок статусу повторюються; за потреби — винести в `components/ui`
   (не блокує).
9. [дрібне] `apps/api/src/branches/branches.test.ts:48,106` — `as unknown as PrismaService` (code-rules забороняє `as unknown as`);
   той самий прийом уже є в M0 (`test-support.test.ts`). → спільний типізований фейк Prisma для тестів у `apps/api/test/`.

## Для наступних модулів

- M3 має закрити AC-M2-04 («філія вже обрана», F-03 крок 3) і AC-M0-09; додати `Branch.bookings` (D-203).
- При злитті з M1/M4 — конфлікти в `schema.prisma`, `contracts/index.ts`, `app.module.ts`, `seed.ts`, `site.ts`, `page.tsx`, `decisions.md` (див. звіт білдера).
