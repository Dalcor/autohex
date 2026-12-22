# PHOTOS — звіт білдера

Підключено оброблені фото власника (коміт 0580817): фото філій на `/branches` і в кроці «Філія», прев’ю посилань `og:image`/`twitter:image`.
Фото героя не змінювалось. Продовження роботи попереднього білдера: його незакомічені зміни переглянуто, збережено й виправлено.

## Що змінено

- `apps/web/src/lib/branch-photos.ts` — мапа slug → WebP 640×480 з alt (D-720); тест — у node-оточенні (у jsdom `import.meta.url` не file:).
- `apps/web/src/components/branches/branch-row.tsx`, `branches-list.tsx`, `app/branches/loading.tsx` — фото в рядку `/branches`:
  телефон — мініатюра 112×84 праворуч від назви, ≥1024 — колонка 2/12; перше `eager`, решта `lazy`; скелетон з місцем під фото (D-721).
  Головна (секція «Філії») — без змін.
- `apps/web/src/components/booking/step-branch.tsx` — фото в картках кроку «Філія» (D-721). Виправлено проти чернетки попередника:
  `::after` label перекривав радіокнопку (Playwright `check()` падав, у всіх M3-сценаріях) — радіо підняте `relative z-10`;
  на ≥640 фото розтягувалось на висоту картки (не 4:3) — `self-start`; радіус фото в картці `rounded-md` замість `rounded-sm`.
- `apps/web/src/lib/site-url.ts`, `app/layout.tsx` — `metadataBase`, `openGraph`, `twitter` з `/images/og/default.webp` 1200×630 (D-722).
- `docs/setup.md`, `apps/web/.env.example` — звідки береться адреса сайту: `VERCEL_PROJECT_PRODUCTION_URL` за замовчуванням,
  `NEXT_PUBLIC_SITE_URL` — лише для власного домену.
- Рішення: `docs/decisions.md` D-720…D-723.

## Тести

| Що перевіряється                                                                                               | Тест                                                       |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Фото є для трьох філій, файли існують, 640×480, alt                                                            | `apps/web/src/lib/branch-photos.test.ts:10`, `:20`         |
| Пріоритет джерел адреси сайту                                                                                  | `apps/web/src/lib/site-url.test.ts:5`, `:11`, `:20`, `:26` |
| `/branches`: фото з alt, width/height, eager/lazy, 4:3, завантажене, без зсуву, без прокрутки, зони ≥ 48       | `apps/web/e2e/flows/PHOTOS.spec.ts:60`                     |
| Скелетон `/branches` резервує той самий розмір фото                                                            | `apps/web/e2e/flows/PHOTOS.spec.ts:102`                    |
| Головна без фото філій                                                                                         | `apps/web/e2e/flows/PHOTOS.spec.ts:135`                    |
| Крок «Філія»: alt, 640×480, на телефоні лише в обраній картці, alt не в назві радіо, клік по фото обирає філію | `apps/web/e2e/flows/PHOTOS.spec.ts:143`                    |
| `og:image`, `twitter:image`, розміри, тип, alt, файл віддається, те саме на `/branches`                        | `apps/web/e2e/flows/PHOTOS.spec.ts:182`                    |

## Перевірки

- `npm run check` — зелений (web: 105 тестів).
- `npm run build` — зелений.
- `npm run e2e` (WEB_PORT=3110, API_PORT=4110, autohex_photos_test) — 472 passed, 14 skipped, 0 failed.
  У першому повному прогоні раз упав `M2-branches.spec.ts:45` (desktop, висота скелетона); окремо 8 повторів і другий повний прогін — зелені.
  Якщо повториться — дивитися на момент виміру висоти скелетона в тесті.

## Скріншоти

- Нові: `docs/screenshots/PHOTOS/` — `branches`, `branches-first-screen`, `branches-loading`, `booking-branch`, `booking-branch-chosen` (mobile 360 і desktop 1440), `og-default-desktop`.
- Оновлені: `docs/screenshots/M2/F-03-branches-{evening,schedule,sunday}-*`, `M2/branches-loading-*`,
  `docs/screenshots/M3/F-02-booking-branch-*`, `M3/F-03-branches*-*`, `M3/branches-evening-*`.

## Свідомо не зроблено

- Фото в секції «Філії» на головній — місце фото в image-prompts.md лише `/branches` і крок «Філія».
- Окремі OG-картинки для сторінок і JPEG-копія OG — не потрібні зараз (D-722, як скасувати).
- alt у слотах `docs/image-prompts.md` не змінено: це задум для генерації; alt у коді описує фактичні фото (D-723).

## Коло 2

Злито `autohex-step1` (конфлікт у decisions.md: D-700…D-712, D-720…D-724, D-760 — без дублів, один прогін prettier); після мержу — `npm install` (нова залежність SWAGGER).

| Зауваження | Що зроблено                                                                                                                                                                                           | Перевірка                                               |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| R1         | `openGraph`/`twitter` у layout без title/description — Next бере їх зі сторінки (`og:title` /services = «Послуги і ціни · AutoHex»)                                                                   | `PHOTOS.spec.ts:207`                                    |
| R2         | фото кроку «Філія» `eager`                                                                                                                                                                            | `PHOTOS.spec.ts:143`                                    |
| R4         | `og/default.jpg` 1200×630, 102 КБ, з `og-default-owner.jpg` через `images:process`; WebP прибрано; скрипт і валідація слотів дозволяють `.jpg` лише для `og-*`; D-724, design.md §6, image-prompts.md | `PHOTOS.spec.ts:207`, `scripts/lib/image-slots.test.ts` |
| R5         | `VERCEL_ENV=production` без адреси — `resolveSiteUrl` кидає помилку, `next.config.ts` її викликає → падає збірка                                                                                      | `site-url.test.ts:30`                                   |
| R6         | setup.md: статичні сторінки — під час збірки, динамічні — у рантаймі, після зміни _Redeploy_                                                                                                          | —                                                       |
| R7         | Tab на радіо → контур 3 px на картці, ArrowDown обирає й фокусує наступну                                                                                                                             | `PHOTOS.spec.ts:184`                                    |
| R8         | D-724 тепер існує (OG у JPEG) — посилання «D-720…D-724» коректне                                                                                                                                      | —                                                       |
| R9         | D-721: «eager без priority» — явний виняток зі скілу images п. 2 з причиною                                                                                                                           | —                                                       |
| Дизайн 1   | мініатюра /branches на телефоні 96×72 (+скелетон), рядок росте на ~16 px; D-721 виправлено                                                                                                            | `PHOTOS.spec.ts:60`, `:102`                             |
| Дизайн 2   | фото обраної картки на телефоні 192×144; `booking-branch-chosen` знято в межах вікна                                                                                                                  | `PHOTOS.spec.ts:143`                                    |
| Дизайн 3   | телефон на /branches ≥1024 `lg:-mt-3` (зона 48 лишається), так само в скелетоні                                                                                                                       | скріншот `PHOTOS/branches-desktop.png`                  |

Перевірки: `npm run check` зелений (web 106 тестів), `npm run build` зелений, повний `npm run e2e` — 474 passed, 14 skipped, 0 failed.
Нові скріншоти: `docs/screenshots/PHOTOS/booking-branch-keyboard-{mobile,desktop}.png`; решта PHOTOS і M2/M3 (рядки /branches, крок «Філія») оновлені.

## Коло 3

| Зауваження                   | Що зроблено                                                                                                                                                                                                                                          | Перевірка                                                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1 (eager на прихованих фото) | мініатюра ≥640 — `<picture>`: eager-фото + `<source media="(max-width: 639px)">` на прозорий data-GIF 1×1; фото обраної картки на телефоні — окремий `next/image`, рендериться після вибору, `lazy`, `sm:hidden`. Коментарі, тест і D-721 виправлено | `PHOTOS.spec.ts:143`: 360 px — 0 запитів `/_next/image…branches` до вибору, 1 після; 1440 px — 3 мініатюри завантажені |
| 2 (скіл images)              | `.claude/skills/images/SKILL.md` п. 1 — виняток D-724 для `og-*`                                                                                                                                                                                     | —                                                                                                                      |
| 3 (подвійний фокус)          | `focus-visible:outline-none` на радіо, контур лише на картці                                                                                                                                                                                         | `PHOTOS.spec.ts:184`, скріншоти `booking-branch-keyboard-*`                                                            |
| 4 (вага OG)                  | `images:process` перекодовував результат удруге (`sharp(buffer).toFile`) — тепер пише буфер як є; OG перегенеровано: 104 226 байт ≈ 102 КіБ, якість 80; D-724 оновлено                                                                               | —                                                                                                                      |

D-724 — свідоме відхилення від тексту задачі (`default.webp`) за рішенням оркестратора; власнику до відома.

Перевірки: `npm run check` і `npm run build` зелені; e2e PHOTOS, F-02, F-03, M2-branches (mobile і desktop) — 46 passed.
