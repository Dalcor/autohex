/**
 * Контент дизайн-проби. Значення дзеркалять сид із docs/spec.md. Адреси й телефони — демо (D-014).
 * Філії, вільний час і швидкий запис — з API (M2, M3); «Популярні послуги» і /services — з GET /services (M1).
 * popularServices лишився лише для двох цін у тексті героя до M9 (D-106).
 */
export const contactPhone = { display: '044 334 12 90', href: 'tel:+380443341290' };

export type PopularService = {
  slug: string;
  name: string;
  priceUah: number;
  from?: boolean;
  durationMin: number;
};

// prettier-ignore
export const popularServices: PopularService[] = [
  { slug: 'oil-change', name: 'Заміна моторної оливи і\u00a0фільтра', priceUah: 450, from: true, durationMin: 30 },
  { slug: 'brake-pads-front', name: 'Заміна передніх гальмівних колодок', priceUah: 700, durationMin: 45 },
  { slug: 'wheel-alignment-3d', name: 'Розвал-сходження 3D', priceUah: 900, durationMin: 45 },
  { slug: 'engine-diagnostics', name: "Комп’ютерна діагностика двигуна", priceUah: 600, durationMin: 30 },
  { slug: 'ac-refill', name: 'Заправка кондиціонера', priceUah: 1200, durationMin: 45 },
  { slug: 'tire-fitting-r17-r19', name: 'Шиномонтаж комплекту R17–R19', priceUah: 1200, durationMin: 60 },
];

export function routeUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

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
