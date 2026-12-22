# PHOTOS — рев’ю коду, коло 1 (2026-12-22)

Задача: PHOTOS — фото філій і OG-прев’ю — НЕ ПРИЙНЯТО

Гілка `module/photos`, diff `autohex-step1...HEAD` (6 комітів, 8265558..560e3da).

## Перевірки

- `npm run check` — зелений (web 105 тестів, contracts/scripts 15).
- `npm run build` — зелений; у `.next/server/app/{services,booking}.html` перевірено фактичні мета-теги.
- e2e (WEB_PORT=3121, API_PORT=4121, окрема база): `M2-branches.spec.ts:45` + `PHOTOS.spec.ts` `--repeat-each=8` — 96/96 зелені.
  Повний прогін `e2e/flows`: 459 passed, 13 skipped, 2 failed — `M1-e2e.spec.ts:388` (offline) і `M5-e2e.spec.ts:75` (фільтри),
  обидва не стосуються PHOTOS і зелені після `--last-failed`. Скріншоти після мого прогону відновлено (`git checkout`).
- Секрети: нових немає. `any`, `@ts-ignore`, `eslint-disable`, `console.log` — немає.
- Розміри файлів: філії 21–48 КБ (≤ 80), OG 77 КБ (≤ 200), WebP: філії 640×480, OG 1200×630 — збігаються з кодом.

## AC (регресія M2/M3)

- AC-M2-01 ✓ (F-03.spec.ts:28), AC-M2-03 ✓ (F-03.spec.ts:28, branches.test.ts:38), AC-M2-04 ✓ (F-03.spec.ts:113) — посилання
  «Записатися…» лишилось у рядку з фото, філія обрана; зелене в повному прогоні.
- AC-M3-01 ✓ (F-02.spec.ts:28) — `chooseBranch` (`check()` радіокнопки) працює, бо радіо над шаром `::after` (`z-10`).
- D-720/D-721/D-722 ✓ (PHOTOS.spec.ts:60, :102, :135, :143, :182; branch-photos.test.ts; site-url.test.ts).

## Зауваження (за пріоритетом)

1. [важливо] apps/web/src/app/layout.tsx:39-40, :45-46 — `openGraph.title/description` і `twitter.title/description` задані
   явно в кореневому layout, тому на всіх сторінках прев’ю показує заголовок і опис головної. Перевірено у збірці: `/services` має
   `<meta name="description" content="Прайс AutoHex: …">`, але `og:title` = «AutoHex — ремонт авто в Києві з ціною до приїзду»,
   `og:description` = опис головної; так само `/booking`, `/branches`, `/privacy`. Next 16 (`postProcessMetadata` → `inheritFromMetadata`)
   сам бере `og:title`/`og:description`/`twitter:*` з `title`/`description` сторінки, якщо в openGraph їх немає.
   → Прибрати `title` і `description` з `openGraph` і `twitter` (лишити `images`, `type`, `locale`, `siteName`, `card`) і додати в
   PHOTOS.spec.ts:182 перевірку, що на `/services` `og:title` містить «Послуги і ціни». (Завдання: «чи не зламано SEO/metadata інших сторінок».)
2. [важливо] apps/web/src/components/booking/step-branch.tsx:110 — усі фото в кроці «Філія» `loading="lazy"`, хоча на ≥640 вони
   в першому екрані. Next під час e2e пише: `Image with src "/images/branches/obolon.webp" was detected as the Largest Contentful Paint (LCP).
   Please add the loading="eager" property if this image is above the fold.` Порушує вимогу задачі «lazy поза першим екраном» і
   скіл images, п. 2. → Для карток кроку «Філія» `loading="eager"` (три мініатюри 128×96 у першому екрані; на телефоні невибрані —
   `display:none`, браузер їх не вантажить), тест у PHOTOS.spec.ts:154 — оновити.
3. [важливо] docs/decisions.md — гілка відстає від `autohex-step1` на 3 коміти (c495cc7 prettier, 228035f/a4645ca з D-760);
   `git merge-tree` дає CONFLICT у `docs/decisions.md` (обидві сторони переформатували всю таблицю prettier-ом: у diff 164/168 рядків
   замість 4 нових). → Перебазувати на `autohex-step1`, зберегти D-760, додати D-720…D-723 і прогнати prettier один раз.
4. [дрібниця] OG у WebP (apps/web/src/app/layout.tsx:23-29). Telegram, Facebook, X, Slack WebP у прев’ю показують; Viber, LinkedIn і
   частина версій WhatsApp — ненадійно або ні, а Viber для аудиторії в Україні основний. Правило «лише WebP» стосується картинок
   на сторінках, OG сайт не рендерить. → Рекомендую власнику: `og/default.jpg` 1200×630 (≤ 300 КБ, якість ~80) як основне `og:image`
   (WebP можна лишити другим елементом масиву); записати в decisions як виняток зі скілу images. Вимога задачі явно назвала
   `default.webp`, тож це питання власнику, а не помилка білдера.
5. [дрібниця] apps/web/src/lib/site-url.ts:8-15 — у production без жодної змінної (вимкнено «Automatically expose System Environment
   Variables» на Vercel або деплой не на Vercel) тихо береться `http://localhost:3000`, і всі `og:image` вказують на localhost.
   → Як для `API_URL` (D-609): при `VERCEL_ENV=production` без адреси — падіння збірки з людським повідомленням, або хоча б тест на це.
6. [дрібниця] docs/setup.md:137 — «читається під час збірки» точне лише для статичних сторінок (`/services`, `/booking`…); динамічні
   (`/`, `/branches`, `/privacy`) рахують `metadataBase` у рантаймі (`env.NEXT_PUBLIC_SITE_URL` через параметр не вшивається).
   Наслідок однаковий (після зміни — Redeploy), але формулювання варто уточнити.
7. [дрібниця] Немає тесту клавіатури для нової розмітки карток «Філія»: Tab на радіо → видимий контур картки (`has-[:focus-visible]`) →
   ArrowDown обирає наступну філію. Семантика нативних radio не змінилась, ризик низький, але структура (label + ::after + фото поза label)
   нова. → Додати короткий кейс у PHOTOS.spec.ts.
8. [дрібниця] apps/web/e2e/flows/PHOTOS.spec.ts:9 — посилання на «D-720…D-724», рішення D-724 не існує → «D-720…D-723».
9. [дрібниця] apps/web/src/components/branches/branch-row.tsx:111 — перше фото `/branches` `eager` без `priority`/`fetchPriority`,
   тоді як скіл images п. 2 вимагає `priority` для першого зображення в першому екрані. Відхилення описане в D-721 і Next 16 на `eager`
   не скаржиться — достатньо дописати в D-721 явно «виняток зі скілу images п. 2».

## Окремі питання з завдання

- **D-722, `VERCEL_PROJECT_PRODUCTION_URL`.** Системна змінна Vercel, доступна і під час збірки, і в рантаймі функцій (якщо ввімкнено
  «Automatically expose System Environment Variables» — за замовчуванням так). Значення — production-домен проєкту (власний домен,
  якщо підключено, інакше `<project>.vercel.app`) і в production, і в preview. Тому статичні сторінки отримують правильну адресу під час
  збірки, динамічні — у рантаймі. На preview `og:image` вказує на production-домен — прийнятно (файл той самий), але якщо на preview
  змінити OG-картинку, прев’ю покаже стару, а до першого production-деплою посилання бите. Локально змінної немає → `WEB_PORT`
  або `http://localhost:3000`, що й перевіряє site-url.test.ts. Порядок «WEB_PORT першим» безпечний: на Vercel `WEB_PORT` не задається.
- **Доступність вибору філії.** Фото поза `<label>` — alt не потрапляє в назву radio (перевірено тестом :159); у режимі читання
  скрінрідер прочитає фото окремо після картки, у fieldset з legend «Оберіть філію» — нормально. Клік по фото обирає філію через `::after`
  label (absolute, над нестатичними дітьми), радіо `relative z-10` — над шаром, тож `check()` і клік у сам кружок працюють. Контур
  фокусу на картці через `has-[:focus-visible]` збережено.
- **Нестабільний `M2-branches.spec.ts:45`.** Не відтворився: 8/8 окремо і зелений у повному прогоні. Зміни скелетона його скоріше
  стабілізують, ніж ламають: на десктопі висоту рядка і в скелетоні, і в даних задає фото 4:3 у колонці 2/12 (~180×135), а за
  скріншотами `PHOTOS/branches-loading-desktop` і `branches-first-screen-desktop` геометрія рядків збігається. Ймовірніша причина
  попереднього падіння — момент виміру `loadedHeight` одразу після появи `branch-obolon`, поки підпис кнопки («Записатися сюди» →
  «Записатися на 11:30») і шрифти ще міняють ширину кнопок у колонці 4/12 (кнопки можуть перенестися на другий рядок). Якщо повториться —
  міряти після `toHaveCount(3)` реальних рядків і стабільної кнопки з часом, і логувати обидві висоти.
- **Головна.** Секція «Філії» без фото (PHOTOS.spec.ts:135); розмітка без фото перебудована (телефон і кнопки у вкладеній сітці 6/12), але
  скріншоти M1 у гілці не змінились — візуально без регресії.
