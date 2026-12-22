# Зображення сайту: місця, промпти, генерація

Цей файл — **джерело правди** для зображень. Його читають обидва скрипти:

- `scripts/generate-images.ts` генерує варіанти через Gemini API в `assets/images/raw/<slot>/`;
- `scripts/process-images.ts` бере обраний варіант, конвертує у WebP (прев’ю og-* — у JPEG, D-724), ріже під розміри і кладе туди, де його чекає сайт.

Машинно читаються лише блок ` ```prompt-prefix ` і блоки ` ```image-slot ` (JSON). Решта тексту — для людей.
Правила зображень — `docs/design.md` (розділ 6) і скіл `.claude/skills/images`.

## Перелік місць

| Слот              | Сторінка · секція                                          | Призначення                                | Генерація             | Вихідні файли (WebP; og — JPEG)                                | Варіантів | Коли потрібне        |
| ----------------- | ---------------------------------------------------------- | ------------------------------------------ | --------------------- | -------------------------------------------------------------- | --------- | -------------------- |
| `hero-workshop`   | `/` · герой (десктоп ≥1024)                                | Показати реальну майстерню й роботу руками | 4:3                   | `apps/web/public/images/home/hero-workshop.webp` 960×720       | 3         | зараз (дизайн-проба) |
| `branch-obolon`   | `/branches` · рядок філії; крок «Філія» в записі           | Клієнт упізнає місце, коли під’їде         | 4:3                   | `apps/web/public/images/branches/obolon.webp` 640×480          | 3         | M2                   |
| `branch-pozniaky` | те саме                                                    | те саме                                    | 4:3                   | `apps/web/public/images/branches/pozniaky.webp` 640×480        | 3         | M2                   |
| `branch-teremky`  | те саме                                                    | те саме                                    | 4:3                   | `apps/web/public/images/branches/teremky.webp` 640×480         | 3         | M2                   |
| `og-default`      | усі сторінки · прев’ю посилання в месенджерах і соцмережах | Впізнаване прев’ю без тексту на картинці   | 16:9 → обрізка 1.91:1 | `apps/web/public/images/og/default.jpg` 1200×630 (JPEG, D-724) | 3         | M0                   |

Логотип, іконки й ілюстрації сюди не входять: логотип — SVG-компонент, іконки — `lucide-react`, SVG-ілюстрації заборонені.

## Спільний стильовий префікс

Додається на початок кожного промпту. Узгоджений з `docs/design.md`: теплий світлий нейтральний фон, графітові відтінки,
жовтий лише дрібною деталлю, без глянцю.

```prompt-prefix
Documentary photograph taken inside a real, working independent car repair shop in Kyiv, Ukraine, in 2026.
Style: honest reportage, not advertising. Eye-level or slightly lower camera, 35mm lens, f/2.8, natural perspective, no wide-angle distortion.
Light: soft daylight from high windows mixed with neutral 4000K LED panels; gentle contrast; no dramatic spotlights, no lens flares, no neon.
Palette: warm off-white walls and concrete floor, graphite and dark grey work uniforms and equipment, muted silver and dark car paint; the only saturated colour is a small safety-yellow detail (floor marking line, tool handle or lift arm pad).
Cars: ordinary cars common on Ukrainian roads (mid-size sedans, compact crossovers, hatchbacks), 5–12 years old, clean but not showroom-new, with no visible brand badges or emblems.
People: mechanics in plain dark grey work uniforms without logos, focused on the task, faces turned away or out of focus, nobody looking at the camera, no posed smiles.
Realism: real textures, slight wear on tools and floor, believable clutter kept tidy; light film grain; true-to-life colours.
Strictly no text, letters, numbers, signs, posters, licence plates, logos or watermarks anywhere in the image. No glossy stock-photo look, no CGI or 3D render look, no futuristic elements, no HDR.
```

## Слоти

### hero-workshop · головна, герой

```image-slot
{
  "slot": "hero-workshop",
  "page": "/",
  "section": "Герой (десктоп)",
  "purpose": "Показати реальну майстерню й роботу руками поруч із ціною і вільним часом",
  "aspectRatio": "4:3",
  "variants": 3,
  "alt": "Майстер AutoHex знімає колесо з авто на підйомнику",
  "outputs": [{ "path": "apps/web/public/images/home/hero-workshop.webp", "width": 960, "height": 720, "maxKb": 200 }],
  "scene": "A mechanic seen from the side and slightly behind removes a front wheel from a silver mid-size sedan raised on a two-post lift. Focus on his gloved hands, the impact wrench and the exposed brake disc and caliper. Background in soft focus: a tidy tool cart and a second car on the next lift. A thin safety-yellow line on the concrete floor. Composition leaves calm, uncluttered space on the left third."
}
```

### branch-obolon · філія Оболонь

```image-slot
{
  "slot": "branch-obolon",
  "page": "/branches",
  "section": "Рядок філії «Оболонь»; крок «Філія» в записі",
  "purpose": "Клієнт упізнає в’їзд до філії, коли під’їде",
  "aspectRatio": "4:3",
  "variants": 3,
  "alt": "В’їзд до AutoHex Оболонь: відчинені ворота боксу і прийомка",
  "outputs": [{ "path": "apps/web/public/images/branches/obolon.webp", "width": 640, "height": 480, "maxKb": 80 }],
  "scene": "Exterior of a small two-bay car service building in a residential district of Kyiv on an overcast morning: light grey plastered facade, two wide roll-up garage doors, the left one open showing a car on a lift inside, a dark grey car parked at the reception door. A few bare trees and a nine-storey apartment block softly in the background. No signage text visible."
}
```

### branch-pozniaky · філія Позняки

```image-slot
{
  "slot": "branch-pozniaky",
  "page": "/branches",
  "section": "Рядок філії «Позняки»; крок «Філія» в записі",
  "purpose": "Клієнт упізнає в’їзд до філії, коли під’їде",
  "aspectRatio": "4:3",
  "variants": 3,
  "alt": "AutoHex Позняки: три бокси з відчиненими воротами ввечері",
  "outputs": [{ "path": "apps/web/public/images/branches/pozniaky.webp", "width": 640, "height": 480, "maxKb": 80 }],
  "scene": "Exterior of a modern single-storey car service with three bays at early evening twilight, warm interior light spilling out of open roll-up doors onto wet asphalt, cars visible on lifts inside, a newer high-rise residential district of Kyiv softly blurred behind. Dark graphite metal cladding with a thin yellow kerb marking at the entrance. No signage text visible."
}
```

### branch-teremky · філія Теремки

```image-slot
{
  "slot": "branch-teremky",
  "page": "/branches",
  "section": "Рядок філії «Теремки»; крок «Філія» в записі",
  "purpose": "Клієнт упізнає в’їзд до філії, коли під’їде",
  "aspectRatio": "4:3",
  "variants": 3,
  "alt": "AutoHex Теремки: прийомка з видом на робочу зону",
  "outputs": [{ "path": "apps/web/public/images/branches/teremky.webp", "width": 640, "height": 480, "maxKb": 80 }],
  "scene": "Interior of a compact customer reception at a car service: a simple counter, two chairs, a large interior window looking into the workshop where a mechanic works under a raised compact crossover. Off-white walls, dark grey counter, daylight from a side window. Calm, clean, ordinary, not luxurious. No screens with text, no signage."
}
```

### og-default · прев’ю посилань

```image-slot
{
  "slot": "og-default",
  "page": "усі сторінки",
  "section": "Open Graph / прев’ю посилання",
  "purpose": "Впізнаване прев’ю в Telegram, Viber, Facebook без тексту на картинці",
  "aspectRatio": "16:9",
  "variants": 3,
  "alt": "Майстерня AutoHex: авто на підйомнику",
  "outputs": [{ "path": "apps/web/public/images/og/default.jpg", "width": 1200, "height": 630, "maxKb": 300 }],
  "scene": "Wide, calm view along a clean workshop aisle with two cars raised on lifts, one mechanic working under the nearer car on the right, the left half of the frame quieter (wall with neatly hung tools in soft focus). Subject kept away from the top and bottom edges so a 1.91:1 crop works."
}
```

## Як згенерувати вручну (без API)

1. Відкрий застосунок Gemini (gemini.google.com) на **особистому** акаунті й обери модель для зображень.
2. Для потрібного слота скопіюй **префікс** (блок вище) + порожній рядок + поле `scene` зі слота. Додай у кінці:
   `Aspect ratio <aspectRatio зі слота>.`
3. Згенеруй 3 варіанти (тричі «Створити ще» або три окремі запити) і завантаж файли.
4. Поклади їх у `assets/images/raw/<slot>/` з іменами за шаблоном **`<slot>-v1.png`, `<slot>-v2.png`, `<slot>-v3.png`**
   (розширення може бути `.png`, `.jpg`, `.jpeg` або `.webp`). Наприклад: `assets/images/raw/hero-workshop/hero-workshop-v2.jpg`.
5. Обери варіант у `assets/images/selection.json`: `{ "hero-workshop": "hero-workshop-v2.jpg" }`.
6. Запусти обробку: `npm run images:process` (або `npm run images:process -- --only hero-workshop`).
   Скрипт покладе WebP туди, де його чекає сайт (колонка «Вихідні файли»), і надрукує звіт з розмірами.

## Як згенерувати через API

`GEMINI_API_KEY=… npm run images:generate -- --only hero-workshop`, потім кроки 5–6 вище. Як отримати ключ і безпечно його передати —
`docs/setup.md`, розділ «Зображення через Gemini API». Перевірити план без запитів: `npm run images:generate -- --dry-run`.

Усі зображення, згенеровані Gemini, мають невидимий водяний знак SynthID — це нормально і не впливає на сайт.
