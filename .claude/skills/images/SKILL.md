---
name: images
description: Правила зображень AutoHex — лише WebP, оптимізовані, з фіксованими розмірами; заглушки потрібного розміру з промптом для Gemini в docs/image-prompts.md; заборона SVG-ілюстрацій. Використовуй, коли на екрані потрібне фото чи будь-яке зображення.
---

# Зображення

## Правила

1. **Лише WebP.** Якість 75–80. Ліміти: герой ≤ 200 КБ, решта ≤ 80 КБ.
   Виняток (D-724): прев’ю посилань — слоти `og-*` (`og:image`) — JPEG ≤ 300 КБ, бо Viber і частина WhatsApp не показують WebP у прев’ю.
   Не переводь OG назад у WebP; на сторінках JPEG не використовуй.
2. **Фіксовані розміри.** `next/image` з `width`, `height` і `sizes`; контейнер з `aspect-[…]`. Перше зображення в першому екрані — `priority`.
3. **Фото немає → заглушка за цільовим шляхом.** Опиши місце як слот у `docs/image-prompts.md` (блок ```image-slot з розмірами,
   шляхом WebP, alt і сценою; 3 варіанти). Поклади WebP-заглушку точного розміру **туди, де буде фото** (той самий `outputs[].path`),
   щоб заміна фото (`npm run images:process`) не змінювала розмітку. Генерує фото власник: через `npm run images:generate`
   (Gemini API, ключ лише в його оточенні) або вручну в застосунку Gemini. **Агенти генерацію не запускають і ключ не читають.**
4. **SVG-ілюстрації заборонені**: жодних намальованих авто, хвиль, blob-ів, абстрактної геометрії. SVG дозволено лише для логотипа
   (`components/ui/logo.tsx`) та іконок `lucide-react`.
5. `alt` — що на фото, українською, конкретно («Майстер знімає колесо з авто на підйомнику»); декоративне — `alt=""`.

## Створення заглушки

```sh
python3 - <<'PY'
from PIL import Image, ImageDraw, ImageFont
name, w, h = 'branch-obolon', 800, 600          # заміни
im = Image.new('RGB', (w, h), (46, 49, 54)); d = ImageDraw.Draw(im)
f = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 24)
d.rectangle([0, 0, w-1, h-1], outline=(160, 164, 170), width=2)
for i, t in enumerate(['ЗАГЛУШКА ФОТО', f'{name}.webp · {w}×{h}', 'Промпт: docs/image-prompts.md']):
    tw = d.textlength(t, font=f); d.text(((w-tw)/2, h/2-40+i*34), t, fill=(160, 164, 170), font=f)
im.save(f'apps/web/public/images/<тека>/{name}.webp', 'WEBP', quality=78)  # outputs[].path зі слота
PY
```

(На Linux шрифт: `/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf`.) Альтернатива — `cwebp`, `sharp`.

## Слот у docs/image-prompts.md

Скопіюй будь-який наявний блок ```image-slot і зміни поля. Промпт = спільний префікс (не дублюй стиль у `scene`) + `scene` (лише сцена:
що в кадрі, ракурс, композиція). Перевір: `npm run images:generate -- --dry-run --only <slot>` і `npx vitest run --dir scripts`.

Стиль усіх фото: реальна СТО в Києві, денне світло + нейтральні LED, без облич у камеру, без стокових усмішок і рендерів, без тексту
й логотипів, жовтий — лише дрібною деталлю.
