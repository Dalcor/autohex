# M0 «Платформа і дизайн-система» — рев’ю, коло 2

Рев’юер: reviewer · 2026-12-21 · гілка `module/m0-platform` (порівняння з `autohex-step1`, зміни кола 2 — `2383f6e..HEAD`).

```
Модуль: M0 — ПРИЙНЯТО
```

## Перевірки

- `npm run check` — зелений (contracts 3, api 21, web 33, scripts 4; typecheck, lint).
- `npm run build` — зелений (contracts, api, web; `/design-system/error-preview` — динамічна, решта статичні).
- `npm run e2e` — не запускав (за завданням: порти зайняті design-reviewer). E2E-тести прочитано.
- Секрети: `git grep` за шаблоном з правил — порожньо. У доданих рядках немає `any`, `@ts-ignore`, `eslint-disable`, `console.log`.

## AC

| AC       | Результат                                                                                                                                                                    |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-M0-01 | ✓ `apps/web/e2e/flows/F-08.spec.ts:42` (/, /privacy, /design-system, 404; 360 і desktop)                                                                                     |
| AC-M0-02 | ✓ `apps/web/e2e/design-probe.spec.ts:6` — тепер обидві ціни (`700 ₴` і `від 450 ₴`, рядки 24–25) і всі рядки слотів у першому екрані; `M0-pages.spec.ts:8` — href `/booking` |
| AC-M0-03 | ✓ `apps/web/e2e/flows/F-07.spec.ts:12`, `apps/web/src/components/ui/query-view.test.tsx:43`, `apps/web/src/lib/api.test.ts:79`                                               |
| AC-M0-04 | ✓ `apps/web/e2e/flows/F-07.spec.ts:66`                                                                                                                                       |
| AC-M0-05 | ✓ `apps/api/src/common/errors.test.ts:40`, `:52`, `:70` (413 → окремий текст), `:82`; клієнт — `apps/web/src/lib/api.test.ts:33`                                             |
| AC-M0-06 | ✓ `apps/web/e2e/flows/F-08.spec.ts:12`                                                                                                                                       |
| AC-M0-07 | ✓ `apps/web/e2e/flows/M0-pages.spec.ts:30`, `design-probe.spec.ts:83`                                                                                                        |
| AC-M0-08 | ✓ у межах M0 — `design-probe.spec.ts:56`; крок майстра — M3 (D-031)                                                                                                          |
| AC-M0-09 | — перенесено в M2/M3 (D-031)                                                                                                                                                 |
| AC-M0-10 | ✓ у межах M0 — `M0-pages.spec.ts:21`; майстер — M3 (D-031)                                                                                                                   |
| AC-M0-11 | — перенесено в M2 (D-031); статична версія — `design-probe.spec.ts:42`                                                                                                       |

## Зауваження кола 1 — перевірка

1. [важливо] Ізоляція worktree — **виправлено.** `PORT`/`API_URL`/порти прибрано з обох `.env.example`; `apps/api/src/main.ts:13`
   `API_PORT ?? PORT`, web — `apps/web/src/lib/api-url.ts` (`API_PORT` перемагає `API_URL`) з тестом `api-url.test.ts`;
   Playwright передає `API_PORT` і API, і web. dotenv/Next не перезаписують змінні з команди, тож команда з setup.md коректна.
   Кореневий `npm run dev` тепер паралельний (D-041).
2. [важливо] AC-M0-02, друга ціна — **виправлено** (`design-probe.spec.ts:25`).
3. Ключ телефону — **виправлено** (`phoneKey`, тест у `rate-limit.test.ts`). Пояснення, чому не `uaPhoneSchema`, прийнятне.
4. Ріст `Map` — **виправлено** (`sweep` раз на 500 записів, тест).
5. Дубль адреси API — **виправлено** (`resolveApiUrl` у next.config, `serverApiFetch`, e2e-фікстурах; імпорти об’єднано).
6. `NEXT_PUBLIC_API_URL` — **прибрано**.
7. `Checkbox` → `describedById` — **виправлено**.
8. `Icon` у нових компонентах — **виправлено**, політику описано в JSDoc `icon.tsx`.
9. 413 — **виправлено** (`apiMessages.tooLarge`, тест).
10. `console.warn` у скриптах → `process.stdout.write` — **виправлено**.

## Нові зауваження (за пріоритетом)

1. **[дрібниця]** `docs/setup.md:31` — у таблиці досі «`PORT` має пріоритет — так його задає Render», що суперечить D-041 і
   рядку 40 того ж файлу (`API_PORT` перемагає). Там само `:32` — за замовчуванням `API_URL` вказано `http://localhost:${API_PORT}`,
   а фактичний порядок — `API_PORT` → `API_URL` → `localhost:4000`; `:60` — «web з `API_URL` на цей API», хоча Playwright
   більше не задає `API_URL`. → Вирівняти таблицю й п. 2 розділу E2E з D-041.
2. **[дрібниця]** `apps/api/.env.example` (`WEB_ORIGIN=http://localhost:3000`) + `apps/api/src/configure-app.ts:51` — той самий
   клас проблеми, що й зауваження 1 кола 1: `WEB_ORIGIN` з `apps/api/.env` перемагає `WEB_PORT` з команди, тож у worktree
   на 3101 CORS дозволяє 3000. Зараз не впливає (браузер ходить через rewrite, один origin, D-004), але стане пасткою,
   якщо пізніше `WEB_ORIGIN` використають для перевірки Origin/CSRF в адмінці (M6). → Або той самий пріоритет
   (`WEB_PORT` з команди → `http://localhost:${WEB_PORT}`), або закоментувати `WEB_ORIGIN` в `.env.example` як «лише production».
3. **[дрібниця]** `apps/api/src/rate-limit/rate-limit.ts:65, :85-90` — `sweep` спирається на `maxWindowMs`, що оновлюється лише
   в `count`. Якщо `record` колись викличуть без попереднього `count` (або `sweep` до першого `count`), `maxWindowMs = 0`
   і `sweep` видалить усі, навіть свіжі, мітки — ліміт мовчки скинеться. У поточному guard порядок count → record гарантований,
   тому лише дрібниця. → Передавати вікно в `record` або не прибирати, поки `maxWindowMs === 0`.
4. **[дрібниця]** `package.json:13` — `npm run dev` через `( … & … & wait)`: якщо API впаде на старті (зайнятий порт, немає бази),
   web продовжить працювати й показуватиме інлайн-помилки, а падіння легко пропустити в змішаному лозі; також не працює
   в cmd.exe (для проєкту некритично — macOS/Linux/CI). → За бажанням `concurrently --kill-others-on-fail` з префіксами.
5. **[дрібниця]** `apps/web/src/components/site/page-error.tsx:23` — текст «Сервер не відповів…» тепер захардкожено в компоненті
   й повторено в `M0-pages.spec.ts:93`. Не помилка (це UI-копірайт сторінки, не текст API), але якщо текст знадобиться ще десь,
   винести в константу поруч із компонентом і імпортувати в тест.

## Що перевірено і не має зауважень

- Пріоритет портів на Render/Vercel: `API_PORT` там не задається (D-041), отже `PORT`/`API_URL` працюють як раніше.
- `phoneKey`: `+380 (67) …`, `380…`, `0…` → один ключ; порожній/нечисловий рядок → правило не застосовується.
- `Checkbox.after` — посилання поза `<label>` (не перемикає прапорець), 48 px, вирівнювання з підписом; повідомлення під полем
  з тим самим відступом.
- `QueryView.errorMessage` — контекстний текст лише для збою сервера; мережа завжди про інтернет; тест є.
- `vitest.setup.ts` — `afterEach(cleanup)` виправляє накопичення DOM між тестами.
- `/privacy` — зміст на всіх ширинах, перевірено в e2e; `body` flex-колонка + `flex-1` у `PageNotice` — підвал донизу.
- Коміти кола 2 малі, з поясненням «що і навіщо».
