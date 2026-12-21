/**
 * Демо-«зараз» для всіх статусів і слотів дизайн-проби: середа, 13 січня 2027, 10:00 (Київ).
 * Статуси філій і найближчий вільний час узгоджені саме з цим моментом.
 */
export const DEMO_NOW = '2027-01-13T10:00:00+02:00';

/**
 * Контент дизайн-проби. Філії на головній, у підвалі й на /branches уже з API (M2); послуги прийдуть з M1.
 * Значення дзеркалять сид із docs/spec.md. Адреси й телефони — демо (D-014).
 */
export const contactPhone = { display: '044 334 12 90', href: 'tel:+380443341290' };

export type PopularService = {
  slug: string;
  name: string;
  /** Коротка назва для кнопок вибору в швидкому записі. */
  short: string;
  priceUah: number;
  from?: boolean;
  durationMin: number;
  durationLabel: string;
};

// prettier-ignore
export const popularServices: PopularService[] = [
  { slug: 'oil-change', name: 'Заміна моторної оливи і\u00a0фільтра', short: 'Заміна оливи', priceUah: 450, from: true, durationMin: 30, durationLabel: '30 хв' },
  { slug: 'brake-pads-front', name: 'Заміна передніх гальмівних колодок', short: 'Гальмівні колодки', priceUah: 700, durationMin: 45, durationLabel: '45 хв' },
  { slug: 'wheel-alignment-3d', name: 'Розвал-сходження 3D', short: 'Розвал-сходження', priceUah: 900, durationMin: 45, durationLabel: '45 хв' },
  { slug: 'engine-diagnostics', name: "Комп’ютерна діагностика двигуна", short: 'Діагностика двигуна', priceUah: 600, durationMin: 30, durationLabel: '30 хв' },
  { slug: 'ac-refill', name: 'Заправка кондиціонера', short: 'Кондиціонер', priceUah: 1200, durationMin: 45, durationLabel: '45 хв' },
  { slug: 'tire-fitting-r17-r19', name: 'Шиномонтаж комплекту R17–R19', short: 'Шиномонтаж R17–R19', priceUah: 1200, durationMin: 60, durationLabel: '1 год' },
];

/**
 * Назви й адреси філій для текстів, що не залежать від часу: швидкий запис (до M3) і /privacy.
 * Статус, графік, телефони й координати — лише з API (GET /branches, M2); ці значення дзеркалять сид.
 */
export type BranchPreview = { slug: string; name: string; address: string };

export const branches: BranchPreview[] = [
  { slug: 'obolon', name: 'Оболонь', address: 'просп. Степана Бандери, 15' },
  { slug: 'pozniaky', name: 'Позняки', address: 'вул. Здолбунівська, 7' },
  { slug: 'teremky', name: 'Теремки', address: 'просп. Академіка Глушкова, 40' },
];

export function routeUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/** Найближчий вільний час по філіях. Після M3 — з GET /branches/:slug/slots. */
export type NearestSlot = {
  branchSlug: string;
  branchName: string;
  label: string;
  startsAt: string;
};

export const nearestSlots: NearestSlot[] = [
  {
    branchSlug: 'pozniaky',
    branchName: 'Позняки',
    label: 'сьогодні, 12:00',
    startsAt: '2027-01-13T12:00:00+02:00',
  },
  {
    branchSlug: 'obolon',
    branchName: 'Оболонь',
    label: 'сьогодні, 12:30',
    startsAt: '2027-01-13T12:30:00+02:00',
  },
  {
    branchSlug: 'teremky',
    branchName: 'Теремки',
    label: 'сьогодні, 14:00',
    startsAt: '2027-01-13T14:00:00+02:00',
  },
];

/** Симптоми → запис на безкоштовний огляд з підставленим описом проблеми (параметр symptom). */
export const symptoms = [
  { code: 'brake-squeal', label: 'Скрипить під час гальмування' },
  { code: 'check-engine', label: 'Горить Check Engine' },
  { code: 'suspension-knock', label: 'Стукає підвіска на ямах' },
  { code: 'ac-not-cooling', label: 'Кондиціонер не холодить' },
  { code: 'pulls-aside', label: 'Авто тягне вбік' },
  { code: 'no-start', label: 'Погано заводиться зранку' },
] as const;

export function bookingUrl(params: {
  branch?: string;
  services?: string[];
  slot?: string;
  symptom?: string;
}): string {
  const q = new URLSearchParams();
  if (params.branch) q.set('branch', params.branch);
  for (const s of params.services ?? []) q.append('service', s);
  if (params.slot) q.set('slot', params.slot);
  if (params.symptom) q.set('symptom', params.symptom);
  const qs = q.toString();
  return qs ? `/booking?${qs}` : '/booking';
}

/** Українська множина: pluralUk(3, ['філія', 'філії', 'філій']) → «філії». */
export function pluralUk(n: number, forms: readonly [string, string, string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

/** Точка філії на карті (відкривається в застосунку карт на телефоні). Після M7 — власна карта /branches. */
export function mapPointUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
