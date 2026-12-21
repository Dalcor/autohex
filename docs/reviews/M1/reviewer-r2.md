# M1 «Послуги і ціни» — рев'ю коду, коло 2

Рецензент: reviewer · 2026-12-21 · гілка `module/m1-services` (2fe924b), зміни кола: `8e26230..HEAD`.

```
Модуль: M1 — ПРИЙНЯТО
```

Важливе зауваження кола 1 (№ 1, спільна тестова база) закрито й перевірено відтворенням. Блокерів і важливих зауважень
немає, лишились дрібні.

## Перевірки

- `npm run check` **без** `TEST_DATABASE_URL` у `autohex-m1` **одночасно** з `npm run check` у `autohex-m2` — обидва зелені
  (M1: contracts 3, api 32, web 44, scripts 4; M2: 5 / 37 / 40 / 4). Інтеграційних наборів на БД у M2 ще немає, тож
  зіткнення між різними worktree перевірено ще й так: назва бази від теки (`autohex-m1` → `autohex_m1_services_test`,
  `autohex-step1` → `autohex_step1_services_test`, основна копія й CI `autohex` → `autohex_services_test`) — `apps/api/test/test-db.test.ts:5,12`.
- **Повтор сценарію кола 1, що тоді падав:** два одночасні `vitest run src/services/services.test.ts` в одній копії, один без
  `TEST_DATABASE_URL`, другий з `…/autohex_m1_test` (обидва дають ту саму `autohex_m1_services_test`), зсуви 0/1/2/3 с —
  8 з 8 зелені. Другий запуск чекає на `pg_advisory_lock` (тривалість 3,3–3,8 с проти 2,0–2,3 с), а не стирає базу.
- PostgreSQL недоступний (`TEST_DATABASE_URL` на порт 5999) → одне речення: «PostgreSQL недоступний (localhost:5999)… запустіть
  `npm run db:up` або задайте TEST_DATABASE_URL», без стеку з `execFileSync`.
- `npm run build` — зелений, `/services` — `○ (Static)`.
- `prettier --check .` — зелений для файлів гілки (єдине попередження — неза­комічений `docs/reviews/M1/design-r2.md` рецензента дизайну).
- Секрети, `console.log`, `any`, `@ts-ignore`, нові `eslint-disable` у змінах кола — немає. `pg`/`@types/pg` додано
  в devDependencies `apps/api`, версія та сама, що вже тягне `@prisma/adapter-pg` (lockfile узгоджений, `npm ls` чистий).
- E2E не запускав (за завданням).

## Зауваження кола 1 — статус

| № r1 | Було | Статус |
| --- | --- | --- |
| 1 [важливо] | спільна `autohex_services_test` | **закрито** — `apps/api/test/test-db.ts:13-42` (назва від теки), `:52-85` (advisory lock на окремому з'єднанні до кінця набору, `release` в `afterAll`); D-107, `docs/setup.md:21-31`. Відтворено вище |
| 2 [дрібн.] | D-105, ціни лише в браузері | без змін, винесено власнику оркестратором — ок |
| 3 | union замість типу контракту | **закрито** — `apps/web/src/lib/format.ts:25` `Pick<Service, …>` |
| 4 | мертве `durationLabel` | **закрито** — `apps/web/src/lib/site.ts` |
| 5 | порядок колонок на ≥1024 | **закрито** — «назва — ціна — тривалість — кнопка» (`services-catalog.tsx`, `CELL`), D-110 |
| 6 | scroll-spy після відновлення прокрутки | **закрито** — `apps/web/src/components/ui/anchor-tabs.tsx:105-106` (`update()` після підписки) |
| 7 | «оновлюються» без популярних | **закрито** — `pickPopular` з запасними 6 (D-108), тест у `services-catalog.test.tsx` |
| 8 | стек при недоступній БД | **закрито** — див. вище |

## AC (повторно)

| AC | Статус | Тест |
| --- | --- | --- |
| AC-M1-01 | ✓ | `apps/api/src/services/services.test.ts:36`, `apps/web/src/lib/format.test.ts:23`, `services-catalog.test.tsx` (AC-M1-01), `apps/web/e2e/flows/F-01.spec.ts:55` |
| AC-M1-02 | ✓ | `apps/api/src/services/services.test.ts:77` (+ сторінка = відповідь API, `F-01.spec.ts:55`) |
| AC-M1-03 | ✓ | `F-01.spec.ts:92`, `services-catalog.test.tsx` (AC-M1-03) |
| AC-M1-04 | ✓ у межах M1 | `F-01.spec.ts:21`, `services-catalog.test.tsx` (AC-M1-04); «послуга обрана в майстрі» — M3 (D-106) |
| AC-M1-05 | ✓ | `F-01.spec.ts:114`, `services.test.ts:112`, `services-catalog.test.tsx` (AC-M1-05). Запасний набір D-108 вмикається лише без жодної `isPopular`, на сид не впливає |

## Нові дрібні зауваження

1. **[дрібниця]** `apps/web/e2e/flows/M1-services.spec.ts:213` — назва тесту «порожньо: немає популярних → «Послуги оновлюються…»»
   після D-108 неправдива: тест (правильно) віддає порожній каталог `{"categories":[]}`. → Перейменувати на «порожній каталог → …».
2. **[дрібниця]** `apps/api/test/test-db.ts:68` — `pg_advisory_lock` без тайм-ауту: якщо інший процес завис із захопленим lock,
   набір чекає до тайм-ауту `beforeAll` (120 с) і падає з текстом vitest про тайм-аут, а не людським поясненням.
   → `SET lock_timeout`/`pg_try_advisory_lock` у циклі з повідомленням «База … зайнята іншим запуском тестів».
3. **[дрібниця]** `apps/web/src/components/home/popular-services.tsx:59,65` — `pickPopular(data)` рахується двічі (`isEmpty` і рендер);
   дешево, але можна обчислити один раз через `select` у запиті.
4. **[дрібниця]** D-109 (текст помилки «дані», а не «прайс») — розбіжність design-reviewer ↔ AC-M0-03/F-07; рішення білдера
   спирається на spec дослівно — коректно, питання для власника разом із D-105.

## Висновок

ПРИЙНЯТО: усі AC M1 у межах модуля реалізовані й покриті тестами, `check` і `build` зелені, ізоляція тестових баз між
worktree і всередині однієї копії працює. Дрібниці 1–3 можна закрити в наступному колі будь-якого рецензента або при злитті.
