import { symptoms } from '@/lib/site';

/** Код послуги «Огляд і консультація майстра» — «Не знаю, потрібна діагностика». */
export const INSPECTION_SLUG = 'diagnostics-general';

export type EntryParams = {
  branch: string | null;
  services: string[];
  slot: string | null;
  /** Текст симптому для коментаря («Скрипить під час гальмування»). */
  symptomText: string | null;
};

/**
 * Вхідні параметри /booking (docs/spec.md, M3): `branch`, повторюваний `service`, `slot` (разом з `branch`),
 * `symptom` (текст у коментар + огляд). Невідомий симптом і слот без філії тихо ігноруються;
 * чи існують філія, послуги і чи вільний слот — перевіряє майстер, коли дані завантажаться.
 */
export function parseEntryParams(sp: Pick<URLSearchParams, 'get' | 'getAll'>): EntryParams {
  const branch = sp.get('branch')?.trim() || null;
  const services = sp
    .getAll('service')
    .map((s) => s.trim())
    .filter(Boolean);
  const rawSlot = sp.get('slot');
  const slot = branch && rawSlot && !Number.isNaN(new Date(rawSlot).getTime()) ? rawSlot : null;
  const symptom = symptoms.find((s) => s.code === sp.get('symptom'));
  if (symptom && !services.includes(INSPECTION_SLUG)) services.push(INSPECTION_SLUG);
  return {
    branch,
    services: [...new Set(services)].slice(0, 10),
    slot,
    symptomText: symptom?.label ?? null,
  };
}

export function hasEntryParams(p: EntryParams): boolean {
  return Boolean(p.branch || p.services.length || p.slot || p.symptomText);
}
