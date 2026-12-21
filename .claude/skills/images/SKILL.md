---
name: images
description: Правила зображень AutoHex — лише WebP, оптимізовані, з фіксованими розмірами; заглушки потрібного розміру з промптом для Gemini в docs/image-prompts.md; заборона SVG-ілюстрацій. Використовуй, коли на екрані потрібне фото чи будь-яке зображення.
---

# Зображення

## Правила

1. **Лише WebP.** Якість 75–80. Ліміти: герой ≤ 200 КБ, решта ≤ 80 КБ.
2. **Фіксовані розміри.** `next/image` з `width`, `height` і `sizes`; контейнер з `aspect-[…]`. Перше зображення в першому екрані — `priority`.
3. **Фото немає → заглушка.** Створи WebP-заглушку точного розміру в `apps/web/public/images/placeholders/<ім'я>.webp`
   (скрипт нижче) і додай промпт у `docs/image-prompts.md` під тим самим ім'ям: розмір, де використовується, промпт англійською, alt українською.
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
im.save(f'apps/web/public/images/placeholders/{name}.webp', 'WEBP', quality=78)
PY
```

(На Linux шрифт: `/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf`.) Альтернатива — `cwebp`, `sharp`.

## Шаблон промпту (docs/image-prompts.md)

```
## <ім'я>.webp — <w>×<h> (<пропорція>), <сторінка/блок>

> Documentary-style photograph … <сцена>, <ракурс>, <світло>, 35mm, f/2.8, realistic colours. No text, no logos,
> no brand badges, no people looking at the camera. Aspect ratio <пропорція>.

Alt-текст у коді: «…».
```

Стиль усіх фото: реальна СТО, природне світло, без облич у камеру, без стокових усмішок і рендерів, жовтий — лише дрібною деталлю.
