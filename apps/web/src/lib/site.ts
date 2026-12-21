/**
 * Контент дизайн-проби. Після M1/M2 ці дані приходять з API (GET /services, GET /branches);
 * значення дзеркалять сид із docs/spec.md. Адреси й телефони — демо (D-014).
 */
export const contactPhone = { display: '044 334 12 90', href: 'tel:+380443341290' };

export type PopularService = {
  slug: string;
  name: string;
  priceUah: number;
  from?: boolean;
  durationLabel: string;
};

export const popularServices: PopularService[] = [
  {
    slug: 'oil-change',
    name: 'Заміна моторної оливи і фільтра',
    priceUah: 450,
    from: true,
    durationLabel: '30 хв',
  },
  {
    slug: 'brake-pads-front',
    name: 'Заміна передніх гальмівних колодок',
    priceUah: 700,
    durationLabel: '45 хв',
  },
  {
    slug: 'wheel-alignment-3d',
    name: 'Розвал-сходження 3D',
    priceUah: 900,
    durationLabel: '45 хв',
  },
  {
    slug: 'engine-diagnostics',
    name: "Комп'ютерна діагностика двигуна",
    priceUah: 600,
    durationLabel: '30 хв',
  },
  { slug: 'ac-refill', name: 'Заправка кондиціонера', priceUah: 1200, durationLabel: '45 хв' },
  {
    slug: 'tire-fitting-r17-r19',
    name: 'Шиномонтаж комплекту R17–R19',
    priceUah: 1200,
    durationLabel: '1 год',
  },
];

export type BranchPreview = {
  slug: string;
  name: string;
  address: string;
  hours: string;
  todayLabel: string;
  isOpenNow: boolean;
  phone: { display: string; href: string };
  lat: number;
  lng: number;
};

export const branches: BranchPreview[] = [
  {
    slug: 'obolon',
    name: 'Оболонь',
    address: 'просп. Степана Бандери, 15',
    hours: 'пн–сб 08:00–19:00, нд — вихідний',
    todayLabel: 'Відкрито · до 19:00',
    isOpenNow: true,
    phone: { display: '044 334 12 90', href: 'tel:+380443341290' },
    lat: 50.4889,
    lng: 30.4987,
  },
  {
    slug: 'pozniaky',
    name: 'Позняки',
    address: 'вул. Здолбунівська, 7',
    hours: 'щодня 09:00–20:00',
    todayLabel: 'Відкрито · до 20:00',
    isOpenNow: true,
    phone: { display: '044 334 12 91', href: 'tel:+380443341291' },
    lat: 50.3986,
    lng: 30.6371,
  },
  {
    slug: 'teremky',
    name: 'Теремки',
    address: 'просп. Академіка Глушкова, 40',
    hours: 'пн–пт 08:00–18:00, сб 09:00–15:00',
    todayLabel: 'Зачинено · відкриється о 08:00',
    isOpenNow: false,
    phone: { display: '044 334 12 92', href: 'tel:+380443341292' },
    lat: 50.3757,
    lng: 30.4612,
  },
];

export function routeUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
