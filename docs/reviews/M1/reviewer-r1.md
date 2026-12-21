# M1 «Послуги і ціни» — рев'ю коду, коло 1

Рецензент: reviewer · 2026-12-21 · гілка `module/m1-services` (8e26230), diff `autohex-step1...HEAD`.

```
Модуль: M1 — НЕ ПРИЙНЯТО
```

Причина: одне важливе зауваження (№ 1, відтворене): інтеграційні тести API за замовчуванням працюють на спільній
базі `autohex_services_test`, і паралельні `npm run check` у різних worktree ламають один одного (D-030).
Функціонально модуль повний: усі AC M1 у межах M1 реалізовані й покриті тестами, `check` і `build` зелені.

## Перевірки

- `npm run check` (з `TEST_DATABASE_URL=…/autohex_m1_test`, тобто база тестів `autohex_m1_services_test`) — **зелений**:
  typecheck, lint, тести contracts 3, api 30, web 43, scripts 4.
- `npm run build` — **зелений**; `/services` — `○ (Static)` (каркас), дані — у браузері (D-105).
- `prettier --check .` (є в CI) — зелений.
- Секрети (`git grep` з правила) — нічого. `console.log`, `any`, `@ts-ignore` у diff — немає.
  Два `eslint-disable-next-line react-hooks/exhaustive-deps` — обидва з поясненням причини (ок).
- E2E не запускав (за завданням: порти зайняті design-reviewer); e2e-тести прочитав.

## AC

| AC | Статус | Тест |
| --- | --- | --- |
| AC-M1-01 | ✓ | API: `apps/api/src/services/services.test.ts:36` (8 категорій, 20 послуг, порядок, поля без внутрішніх); формат: `apps/web/src/lib/format.test.ts:23`; рендер: `apps/web/src/components/services/services-catalog.test.tsx:74`; браузер: `apps/web/e2e/flows/F-01.spec.ts:55` (8/20, кожна ціна за регекспом, «безкоштовно», «від 450 ₴», примітка під списком) |
| AC-M1-02 | ✓ | `apps/api/src/services/services.test.ts:77` (справжня БД: `isActive=false` зникає з `GET /services`, категорія без активних — теж). UI-половина — опосередковано: сторінка рендерить рівно відповідь API (`F-01.spec.ts:55`). Прийнятно |
| AC-M1-03 | ✓ | `apps/web/e2e/flows/F-01.spec.ts:92` (390 px, `tap`, розділ під липкими табами, `aria-current`, один активний, `#brakes`, sticky під шапкою); `services-catalog.test.tsx:113` |
| AC-M1-04 | ✓ (частково, свідомо) | `F-01.spec.ts:21` → `/booking?service=wheel-alignment-3d`; `services-catalog.test.tsx:101` (рядок не посилання, лише кнопка). «Послуга вже обрана на кроці «Послуги»» — M3 (D-106), погоджено оркестратором |
| AC-M1-05 | ✓ | `F-01.spec.ts:114` (усі `isPopular` з API, 4–6, ціни, посилання); `services.test.ts:112`; `services-catalog.test.tsx:164` |
| AC-M0-03 / F-07 для `/services` | ✓ | `apps/web/e2e/flows/F-07.spec.ts:43`; `services-catalog.test.tsx:149` |
| Стани (0.3) | ✓ | скелетон 3×4, порожній з телефоном, помилка інлайн, мережа, успіх — `apps/web/e2e/flows/M1-services.spec.ts:31,46,64,72,158,168,194` |

Відповідність spec: модель (крім `bookingItems`, D-100 — обґрунтовано), enum, сид (20 послуг, ціни/хвилини збігаються з таблицею,
slug-и узгоджені з AC-M0-08 і AC-M1-04), `GET /services` — формат і поля рівно як у spec, лише активні, за `sortOrder`;
контракт — у `packages/contracts/src/services.ts`, дублів схем немає; `formatUAH` перевикористано, дубль `durationLabel`
у `quick-booking.tsx` прибрано. Публічна відповідь не містить внутрішніх полів (`isActive`, `sortOrder`, `categoryId`) — перевірено тестом.

## Зауваження (за пріоритетом)

1. **[важливо]** `apps/api/test/test-db.ts:12-17` — без `TEST_DATABASE_URL` усі worktree (autohex-step1, m1, m2, m4…) беруть
   одну базу `autohex_services_test`, а `resetTestDb` робить `DROP SCHEMA … CASCADE` + `migrate deploy` + сід.
   `.env` у worktree немає, CI і `npm run check` змінну не задають, тож після злиття M1 кожна паралельна гілка, що запускає
   `check`, ділить цю базу. **Відтворено:** два одночасні `vitest run src/services/services.test.ts` на одній базі —
   при зсуві 0 і 1 с перший падає (`schema "public" already exists` у `reset-test.ts`, `The table public.ServiceCategory
   does not exist`), при зсуві ≥ 2 с — збіг таймінгу, теж можливий. Це випадково червоний `check` у чужому модулі
   (і хибне «НЕ ПРИЙНЯТО» в рев'ю), порушення ізоляції D-030. Тимчасова база рецензента видалена.
   → Зробити назву за замовчуванням унікальною для робочої копії, напр. `autohex_<basename(repoRoot) без autohex->_services_test`
   або з коротким хешем `API_ROOT` (детерміновано на worktree; CI не зачіпає), **або** тримати `pg_advisory_lock` на весь
   набір (у `beforeAll`/`afterAll`) **або** вимагати `TEST_DATABASE_URL` для інтеграційних наборів і падати зрозумілим
   повідомленням. Описати правило в `docs/setup.md` і доповнити D-030 (ізоляція поширюється на бази інтеграційних тестів).
   Поточний опис у `docs/setup.md:21-23` («за замовчуванням `autohex_services_test`») прямо закладає зіткнення.

2. **[дрібниця]** D-105 (ціни лише в браузері). Суперечить spec 0.1 («Публічні сторінки — Server Components з даними з API»),
   але F-07 (user-flows) прямо вимагає перехоплювати `GET /api/services` у браузері — тобто spec сам себе суперечить, і білдер
   зафіксував вибір з причиною й альтернативою, як велить CLAUDE.md. Наслідок для SEO реальний: у HTML `/services` немає жодної
   ціни й назви послуги (лише H1 і примітка), а це головна сторінка для пошукових запитів «розвал-сходження ціна Київ».
   → Не блокує M1, але рішення за власником: позначити D-105 як «потребує підтвердження власника» і внести в `docs/ideas.md`
   варіант «prefetch на сервері + `HydrationBoundary`, F-07 переписати на збій API через `/__test__`». Не відкладати далі
   публічного релізу.

3. **[дрібниця]** `apps/web/src/lib/format.ts:23` — `formatServicePrice(s: { priceType: 'FIXED' | 'FROM'; … })` дублює union
   замість типу з контракту → `Pick<Service, 'priceType' | 'priceUah'>` з `@autohex/contracts` (code-rules: контракти в одному місці).

4. **[дрібниця]** `apps/web/src/lib/site.ts:22,27-32` — поле `durationLabel` у `popularServices` більше ніде не читається
   (головна тепер бере тривалість з API через `formatDuration`) — мертвий код → прибрати.

5. **[дрібниця]** `apps/web/src/components/services/services-catalog.tsx:32-36` — на ≥1024 порядок колонок «назва — тривалість —
   ціна», а spec M1 (UI) каже «назва — ціна — тривалість»; на мобільному ціна праворуч від назви — ок. → Або поміняти `lg:order`,
   або зафіксувати відхилення в decisions (на розсуд design-reviewer).

6. **[дрібниця]** `apps/web/src/components/ui/anchor-tabs.tsx:80-112` — scroll-spy не обчислює активний таб одразу після монтування:
   якщо браузер відновив позицію прокрутки (перезавантаження, «Назад» з `/booking`), активним лишається «Діагностика», доки
   користувач не прокрутить. → Викликати `update()` один раз в ефекті після підписки.

7. **[дрібниця]** `apps/web/src/components/home/popular-services.tsx:43-44` — якщо послуги є, але жодна не `isPopular`, блок пише
   «Послуги оновлюються. Зателефонуйте…», хоча прайс на `/services` працює. → Для цього випадку краще порожній стан з дією
   «Усі послуги і ціни» (або сховати блок); не критично, бо сид завжди має 6 популярних.

8. **[дрібниця]** `npm run check` тепер потребує запущеного PostgreSQL (раніше — ні). Задокументовано в `docs/setup.md:21`, CI має
   сервіс postgres у job `quality` — ок; варто, щоб `test-db.ts` при недоступній БД падав коротким людським повідомленням
   «Запустіть `npm run db:up`», а не стеком `execFileSync`.

## Оцінка окремих питань оркестратора

- **D-105** — див. № 2: обґрунтовано суперечністю spec 0.1 ↔ F-07, оформлено правильно; для SEO — втрата, рішення варто
  винести власнику. Не блокер M1.
- **База `autohex_services_test` за замовчуванням** — див. № 1: так, паралельні worktree зіткнуться; відтворено, це
  важливе зауваження, через яке модуль не прийнято.

## Що повернути білдеру

Обов'язково — № 1. Бажано в тому ж колі — № 3, 4, 6 (дрібні, по кілька рядків). № 2 — запис для власника, № 5 — за рішенням design-reviewer.
