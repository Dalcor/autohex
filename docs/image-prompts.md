# Промпти для зображень (Gemini)

Кожна заглушка в `apps/web/public/images/placeholders/` має тут промпт під тим самим ім’ям файлу.
Після генерації: експорт у **WebP**, якість 75–80, точний розмір з таблиці, файл кладеться в `apps/web/public/images/`
з тим самим ім’ям, а шлях у коді змінюється з `placeholders/…` на `images/…`. Розмітка (width/height) не змінюється.

Загальні вимоги до всіх фото: реалістична фотографія, не рендер і не ілюстрація; природне світло цеху; без облич у камеру
й без усмішок на камеру; без логотипів реальних брендів авто й інструментів; без тексту в кадрі; нейтральна теплувата
палітра, жовтий допустимий лише як дрібна деталь (розмітка на підлозі, ручка інструмента).

## hero-workshop.webp — 960×720 (4:3), головна, перший екран

> Documentary-style photograph inside a clean, modern independent car repair workshop in Kyiv. A mechanic in a dark grey work
> uniform, seen from the side and slightly behind, is removing a wheel from a silver mid-size sedan raised on a two-post lift.
> Focus on hands, impact wrench and the brake disc; face not visible. Concrete floor with a thin yellow safety line, tool cart in
> soft focus in the background. Natural daylight from high windows mixed with neutral LED light, realistic colours, slight film
> grain, 35mm lens, f/2.8, shallow depth of field. No text, no logos, no brand badges, no people looking at the camera.
> Aspect ratio 4:3.

Alt-текст у коді: «Майстер AutoHex знімає колесо з авто на підйомнику».
