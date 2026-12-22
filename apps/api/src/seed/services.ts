import type { PriceType, PrismaClient } from '../generated/prisma/client';

/**
 * Каталог послуг для сиду (docs/spec.md, M1, таблиця «Сид»): 8 категорій, 20 послуг.
 * Ціни — за роботу, орієнтири для Києва 2026; власник може змінити. Популярні (isPopular) —
 * ті 6, що на головній у дизайн-пробі (D-102).
 */
export type SeedService = {
  slug: string;
  name: string;
  description: string;
  priceType: PriceType;
  priceUah: number;
  durationMin: number;
  isPopular?: boolean;
};

export type SeedCategory = { slug: string; name: string; services: SeedService[] };

// prettier-ignore
export const serviceCatalog: SeedCategory[] = [
  {
    slug: 'diagnostics',
    name: 'Діагностика',
    services: [
      { slug: 'engine-diagnostics', name: 'Комп’ютерна діагностика двигуна', description: 'Зчитуємо коди помилок сканером і перевіряємо датчики. Роздруківку з висновком віддаємо вам.', priceType: 'FIXED', priceUah: 600, durationMin: 30, isPopular: true },
      { slug: 'suspension-diagnostics', name: 'Діагностика ходової частини', description: 'Перевіряємо на підйомнику сайлентблоки, кульові опори, рульові тяги й амортизатори.', priceType: 'FIXED', priceUah: 400, durationMin: 30 },
      { slug: 'pre-purchase-inspection', name: 'Перевірка авто перед купівлею', description: 'Діагностика двигуна й ходової, товщина фарби по кузову, огляд знизу на підйомнику.', priceType: 'FIXED', priceUah: 1500, durationMin: 90 },
      { slug: 'diagnostics-general', name: 'Огляд і консультація майстра', description: 'Майстер слухає, що відбувається з авто, оглядає його і називає причину й ціну ремонту.', priceType: 'FIXED', priceUah: 0, durationMin: 20 },
    ],
  },
  {
    slug: 'maintenance',
    name: 'ТО',
    services: [
      { slug: 'oil-change', name: 'Заміна моторної оливи і масляного фільтра', description: 'Зливаємо стару оливу, міняємо фільтр, заливаємо нову за допуском виробника.', priceType: 'FROM', priceUah: 450, durationMin: 30, isPopular: true },
      { slug: 'cabin-filter', name: 'Заміна салонного фільтра', description: 'Міняємо фільтр, що чистить повітря в салоні. Радимо раз на рік або кожні 15 000 км.', priceType: 'FIXED', priceUah: 200, durationMin: 15 },
      { slug: 'scheduled-maintenance', name: 'Планове ТО (оливи, фільтри, огляд)', description: 'Олива й фільтри за регламентом, огляд гальм, ходової й рідин. Ціна залежить від моделі.', priceType: 'FROM', priceUah: 1800, durationMin: 120 },
    ],
  },
  {
    slug: 'brakes',
    name: 'Гальма',
    services: [
      { slug: 'brake-pads-front', name: 'Заміна передніх гальмівних колодок', description: 'Знімаємо колеса, міняємо колодки, чистимо й змащуємо супорти.', priceType: 'FIXED', priceUah: 700, durationMin: 45, isPopular: true },
      { slug: 'brake-discs-pads', name: 'Заміна дисків і колодок (одна вісь)', description: 'Нові диски й колодки на передній або задній осі, перевірка супортів.', priceType: 'FIXED', priceUah: 1400, durationMin: 90 },
      { slug: 'brake-fluid', name: 'Заміна гальмівної рідини', description: 'Повна заміна рідини з прокачуванням усіх контурів.', priceType: 'FIXED', priceUah: 700, durationMin: 45 },
    ],
  },
  {
    slug: 'suspension',
    name: 'Ходова',
    services: [
      { slug: 'wheel-alignment-3d', name: 'Розвал-сходження 3D', description: 'Вимірюємо кути коліс на 3D-стенді і регулюємо. Віддаємо роздруківку «до» і «після».', priceType: 'FIXED', priceUah: 900, durationMin: 45, isPopular: true },
      { slug: 'shock-absorber', name: 'Заміна амортизатора (1 шт.)', description: 'Знімаємо стійку, міняємо амортизатор і пильник. Ціна залежить від конструкції підвіски.', priceType: 'FROM', priceUah: 800, durationMin: 60 },
    ],
  },
  {
    slug: 'tires',
    name: 'Шини',
    services: [
      { slug: 'tire-fitting-r13-r16', name: 'Шиномонтаж комплекту R13–R16', description: 'Зняти й поставити 4 колеса, перемонтувати шини і збалансувати.', priceType: 'FIXED', priceUah: 800, durationMin: 45 },
      { slug: 'tire-fitting-r17-r19', name: 'Шиномонтаж комплекту R17–R19', description: 'Зняти й поставити 4 колеса, перемонтувати шини і збалансувати.', priceType: 'FIXED', priceUah: 1200, durationMin: 60, isPopular: true },
    ],
  },
  {
    slug: 'air-conditioning',
    name: 'Кондиціонер',
    services: [
      { slug: 'ac-refill', name: 'Заправка кондиціонера', description: 'Перевіряємо систему на герметичність і заправляємо фреоном з оливою за нормою авто.', priceType: 'FIXED', priceUah: 1200, durationMin: 45, isPopular: true },
      { slug: 'ac-disinfection', name: 'Антибактеріальна обробка системи', description: 'Обробляємо випарник і повітроводи від запаху й цвілі.', priceType: 'FIXED', priceUah: 600, durationMin: 30 },
    ],
  },
  {
    slug: 'electrical',
    name: 'Електрика',
    services: [
      { slug: 'battery-replacement', name: 'Заміна акумулятора', description: 'Знімаємо старий акумулятор, ставимо новий і перевіряємо зарядку генератора.', priceType: 'FIXED', priceUah: 250, durationMin: 20 },
    ],
  },
  {
    slug: 'body',
    name: 'Кузов і фарбування',
    services: [
      { slug: 'panel-painting', name: 'Фарбування одного елемента', description: 'Підготовка, ґрунт і фарба в колір кузова. Точну ціну назвемо після огляду.', priceType: 'FROM', priceUah: 4500, durationMin: 480 },
      { slug: 'pdr-dent-removal', name: 'Видалення вм’ятин без фарбування (PDR)', description: 'Виправляємо вм’ятину з внутрішнього боку, заводська фарба лишається.', priceType: 'FROM', priceUah: 800, durationMin: 60 },
      { slug: 'body-polishing', name: 'Полірування кузова', description: 'Прибираємо дрібні подряпини й матовість лаку в два етапи.', priceType: 'FROM', priceUah: 3500, durationMin: 240 },
    ],
  },
];

/**
 * Створює категорії й послуги, яких ще немає (за slug). Наявні записи не чіпає, щоб повторний
 * сід на dev-базі не перезаписав ціни, змінені вручну (D-103).
 */
export async function seedServices(prisma: PrismaClient): Promise<void> {
  for (const [ci, category] of serviceCatalog.entries()) {
    const saved = await prisma.serviceCategory.upsert({
      where: { slug: category.slug },
      update: {},
      create: { slug: category.slug, name: category.name, sortOrder: (ci + 1) * 10 },
    });
    for (const [si, s] of category.services.entries()) {
      await prisma.service.upsert({
        where: { slug: s.slug },
        update: {},
        create: {
          slug: s.slug,
          categoryId: saved.id,
          name: s.name,
          description: s.description,
          priceType: s.priceType,
          priceUah: s.priceUah,
          durationMin: s.durationMin,
          isPopular: s.isPopular ?? false,
          sortOrder: (si + 1) * 10,
        },
      });
    }
  }
}
