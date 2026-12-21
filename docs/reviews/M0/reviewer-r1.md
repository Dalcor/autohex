# M0 «Платформа і дизайн-система» — рев’ю, коло 1

Рев’юер: reviewer · 2026-12-21 · гілка `module/m0-platform` (порівняння з `autohex-step1`).

```
Модуль: M0 — НЕ ПРИЙНЯТО
```

## Перевірки

- `npm run check` — зелений (contracts 3 + api 18 + web 30 + scripts 4 тестів; typecheck, lint).
- `npm run build` — зелений (contracts, api, web; `/design-system/error-preview` — динамічна).
- `npm run e2e` — не запускав (за завданням: порти зайняті design-reviewer). E2E-тести прочитано вручну.
- Секрети: `git grep` за шаблоном з правил — порожньо. `any`, `@ts-ignore`, `eslint-disable`, `console.log` — немає.
  Нових растрових/SVG-зображень, крім скріншотів у `docs/screenshots/M0/`, немає.

## AC

| AC       | Результат                                                                                                                                                                                                                                                                                           |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-M0-01 | ✓ `apps/web/e2e/flows/F-08.spec.ts:42` (/, /privacy, /design-system, 404; mobile 360 і desktop), `design-probe.spec.ts:6`, `:54`                                                                                                                                                                    |
| AC-M0-02 | ✗ частково: CTA у першому екрані і href `/booking` (`design-probe.spec.ts:6`, `M0-pages.spec.ts:8`), усі 3 рядки слотів `toBeInViewport({ratio:1})` — ✓; **ціни двох популярних робіт** перевірено лише одну (`design-probe.spec.ts:23`, `700 ₴`), «від 450 ₴» не перевіряється — див. зауваження 2 |
| AC-M0-03 | ✓ `apps/web/e2e/flows/F-07.spec.ts:12` (500 з «Error: stack {500}» у message → «Не вдалося завантажити дані. Спробуйте ще раз.», кнопка, повтор відновлює дані; у блоці немає Error/5xx/stack/{), `query-view.test.tsx:43`, `api.test.ts:79`. На блоці вітрини — D-039, прийнятно                   |
| AC-M0-04 | ✓ `F-07.spec.ts:66` (статус 404, H1, посилання на `/` і `/booking`)                                                                                                                                                                                                                                 |
| AC-M0-05 | ✓ `apps/api/src/common/errors.test.ts:40`, `:52` (вкладені поля `car.year`, не-об’єкт → `_form`, зламаний JSON), `:70`; клієнт — `apps/web/src/lib/api.test.ts:33`                                                                                                                                  |
| AC-M0-06 | ✓ `F-08.spec.ts:12` (Escape → закрито, фокус на тригері); `design-probe.spec.ts:121`                                                                                                                                                                                                                |
| AC-M0-07 | ✓ `M0-pages.spec.ts:30` (`document.fonts.check` + перевірка покриття діапазонами, D-038)                                                                                                                                                                                                            |
| AC-M0-08 | ✓ у межах M0: підсумок «Робота від 1 150 ₴, близько 1 год 15 хв» і href — `design-probe.spec.ts:54`. Крок майстра — M3 (D-031)                                                                                                                                                                      |
| AC-M0-09 | — перенесено в M2/M3 (D-031), не оцінюю                                                                                                                                                                                                                                                             |
| AC-M0-10 | ✓ у межах M0: посилання симптому — `M0-pages.spec.ts:21`. Послуга й коментар у майстрі — M3 (D-031)                                                                                                                                                                                                 |
| AC-M0-11 | — перенесено в M2 (D-031); статична версія — `design-probe.spec.ts:40`                                                                                                                                                                                                                              |

Склад M0 зі spec.md і plan.md: Button, TextField, Textarea, Select (Radix), Checkbox (Radix), Card, LinkCard, Badge, Skeleton,
InlineError, EmptyState, Logo, SiteHeader, SiteFooter, Icon — є; `apiFetch`/`ApiRequestError`, `QueryProvider` (retry 1 / 0),
`ZodValidationPipe`, `ApiExceptionFilter`, `RateLimitGuard` (IP/телефон), rewrite `/api/*`, `db:reset:test`, `x-test-now`,
`GET /__test__/mail` (лише `NODE_ENV=test`), фікстури `adminPage`/`resetDb`/`freezeTime`, axe, `saveScreenshot`,
`/privacy` з позначкою «потребує перевірки юристом», `not-found`, `error`, шапка й підвал — є.

## Зауваження (за пріоритетом)

1. **[важливо]** `apps/api/.env.example:2` (`PORT=4000`), `apps/web/.env.example:8` (`API_URL=http://localhost:4000`), `docs/setup.md:45` —
   ізоляція worktree (D-030) ламається, якщо діяти за setup.md. `ConfigModule.forRoot()` підвантажує `apps/api/.env` у `process.env`,
   і `PORT=4000` звідти перемагає `API_PORT=4101` з командного рядка (`main.ts`: `PORT ?? API_PORT`) — API модуля стартує на 4000
   або падає з EADDRINUSE. Так само Next читає `apps/web/.env.local` до `next.config.ts`, і `API_URL=http://localhost:4000` перемагає
   `API_PORT=4101` — web модуля мовчки ходить в API інтеграційної гілки (чужа база, чужий код).
   → Прибрати `PORT` і `API_URL` з `.env.example` (або закоментувати з поясненням «лише для Render/Vercel»), лишивши `API_PORT`;
   або в setup.md показувати команду з явними `PORT=4101 API_URL=http://localhost:4101`. Перевірити командою з setup.md у чистому worktree.
2. **[важливо]** `apps/web/e2e/design-probe.spec.ts:23` — AC-M0-02 вимагає в першому екрані «ціни двох популярних робіт»,
   тест перевіряє лише `700 ₴` (`.first()`). На скріншоті друга ціна є, але «тоді» перевірено не повністю (правило рев’ю, п. 1).
   → Додати `await expect(main.getByText(/від 450 ₴/)).toBeInViewport()` (або перевірити обидві ціни з `heroPrices`).
3. **[дрібниця]** `apps/api/src/rate-limit/rate-limit.ts:31` — `byBodyPhone` нормалізує лише пробіли/дужки/дефіси, тоді як
   `uaPhoneSchema` (`packages/contracts/src/common.ts`) — канонічна нормалізація. `0671111111`, `380671111111` і `+380671111111`
   дають різні ключі, ліміт «3 на годину на номер» обходиться зміною формату. → Брати ключ через ту саму нормалізацію
   (`uaPhoneSchema.safeParse` → `data`, інакше сирий рядок), щоб не дублювати регулярку.
4. **[дрібниця]** `apps/api/src/rate-limit/rate-limit.ts:50-61` — ключі видаляються лише при повторному `count` того самого ключа;
   при багатьох різних IP/телефонах `Map` росте без меж (in-memory, D-034). → Зрідка (наприклад, раз на N `record`) прибирати
   застарілі ключі або обмежити розмір.
5. **[дрібниця]** `apps/web/src/lib/api-server.ts:7-12` дублює обчислення адреси API з `apps/web/next.config.ts:7`
   (і ще раз — `apps/web/e2e/fixtures.ts:9`). → Одна функція в `lib/` (next.config може імпортувати її). Там само `:1` і `:4` —
   два окремі імпорти з `@autohex/contracts`, об’єднати.
6. **[дрібниця]** `apps/web/.env.example:2` — `NEXT_PUBLIC_API_URL` ніде не використовується і суперечить правилу «один origin»
   (spec 0.1, D-004): підштовхує наступні модулі ходити в API напряму з браузера. → Прибрати.
7. **[дрібниця]** `apps/web/src/components/ui/checkbox.tsx:51` — вручну повторено логіку `describedById` з `field-parts.tsx`. → Використати `describedById`.
8. **[дрібниця]** Компонент `Icon` (`components/ui/icon.tsx`) створено, але нові компоненти M0 (`field-parts.tsx:34`, `inline-error.tsx:26`,
   `page-notice.tsx:28`) імпортують іконки lucide напряму з ручними розмірами `size-4/5`. → Або використовувати `Icon` у нових
   компонентах, або описати в коментарі `Icon`, що прямий імпорт lucide допустимий (щоб наступні модулі не гадали).
9. **[дрібниця]** `apps/api/src/common/to-api-error.ts:44-48` — будь-яка 4xx-помилка body-parser (зокрема 413 «тіло завелике», 415) отримує текст `badJson` «Не вдалося прочитати дані форми…». Для 413 це вводить в оману. → Окремий текст для `entity.too.large`
   або нейтральний загальний.
10. **[дрібниця]** `apps/api/prisma/seed.ts:11`, `apps/api/prisma/reset-test.ts:59` — інформаційні повідомлення через `console.warn`
    (обхід заборони `console.log`). Для CLI-скриптів це прийнятно, але краще `process.stdout.write` або `Logger.log`, щоб у лозі
    успіх не виглядав попередженням.

## Що перевірено і не має зауважень

- Фільтр: будь-яка помилка → `ApiError`, невідома → 500 INTERNAL «Щось пішло не так…», стек лише в лог; 404 без «Cannot GET».
- `/__test__/*` і `x-test-now` монтуються лише при `NODE_ENV=test`; `reset` і `db:reset:test` додатково перевіряють суфікс `_test`.
- `RateLimitGuard` синхронний (немає гонки між count і record), відхилені запити не рахуються, час — з `Clock`.
- `apiFetch`: мережа → NETWORK з людським текстом, 5xx-текст сервера не показується, HTML проксі → INTERNAL.
- `QueryView` — 4 стани; `InlineError` — повтор з `aria-busy`/«Завантажуємо…».
- `error.tsx`/`global-error.tsx` використовують проп `retry` — відповідає типам Next 16.5 (`error-boundary.d.ts`).
- Коміти малі, з поясненням «що і навіщо».
