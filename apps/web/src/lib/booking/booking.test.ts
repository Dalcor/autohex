import { describe, expect, it } from 'vitest';
import { parseEntryParams } from './entry';
import { firstMissingStep, canOpenStep } from './steps';
import { quickSummary, selectionSummary } from './totals';
import { emptyDetails } from './store';

const sp = (q: string) => new URLSearchParams(q);

describe('вхідні параметри /booking', () => {
  it('AC-M0-08 branch + повторюваний service', () => {
    expect(
      parseEntryParams(sp('branch=pozniaky&service=brake-pads-front&service=oil-change')),
    ).toEqual({
      branch: 'pozniaky',
      services: ['brake-pads-front', 'oil-change'],
      slot: null,
      symptomText: null,
    });
  });

  it('AC-M0-10 symptom → огляд і текст симптому; невідомий симптом ігнорується', () => {
    expect(parseEntryParams(sp('symptom=brake-squeal'))).toMatchObject({
      services: ['diagnostics-general'],
      symptomText: 'Скрипить під час гальмування',
    });
    expect(parseEntryParams(sp('symptom=nema'))).toMatchObject({ services: [], symptomText: null });
  });

  it('AC-M0-09 slot лише разом з branch і лише валідна дата', () => {
    expect(parseEntryParams(sp('branch=obolon&slot=2027-01-13T11:30:00%2B02:00')).slot).toBe(
      '2027-01-13T11:30:00+02:00',
    );
    expect(parseEntryParams(sp('slot=2027-01-13T11:30:00%2B02:00')).slot).toBeNull();
    expect(parseEntryParams(sp('branch=obolon&slot=вчора')).slot).toBeNull();
  });
});

describe('кроки майстра', () => {
  const draft = { branchSlug: null, serviceSlugs: [], startsAt: null, details: emptyDetails() };

  it('AC-M3-09 філія і послуга обрані → перший крок «Дата і час»; AC-M0-09 філія і час → «Послуги»', () => {
    expect(firstMissingStep(draft)).toBe('branch');
    expect(
      firstMissingStep({ ...draft, branchSlug: 'obolon', serviceSlugs: ['brake-pads-front'] }),
    ).toBe('time');
    const fromHero = { ...draft, branchSlug: 'pozniaky', startsAt: '2027-01-13T11:30:00+02:00' };
    expect(firstMissingStep(fromHero)).toBe('services');
    expect(canOpenStep('review', fromHero)).toBe(false);
    expect(canOpenStep('branch', fromHero)).toBe(true);
  });
});

/** Пробіли formatUAH (нерозривний і вузький) → звичайні, щоб порівнювати з текстом AC. */
const plain = (s: string | null) => s?.replace(/[\u00a0\u202f]/g, ' ') ?? null;

describe('підсумки вибору', () => {
  const pads = { priceUah: 700, priceType: 'FIXED' as const, durationMin: 45 };
  const oil = { priceUah: 450, priceType: 'FROM' as const, durationMin: 30 };
  const inspection = { priceUah: 0, priceType: 'FIXED' as const, durationMin: 20 };

  it('AC-M3-10 «Обрано 2: від 1 150 ₴, близько 1 год 15 хв»', () => {
    expect(plain(selectionSummary([pads, oil]))).toBe('Обрано 2: від 1 150 ₴, близько 1 год 15 хв');
    expect(plain(selectionSummary([inspection]))).toBe('Обрано 1: безкоштовно, близько 20 хв');
    expect(plain(selectionSummary([]))).toBeNull();
  });

  it('AC-M0-08 «Робота від 1 150 ₴, близько 1 год 15 хв»', () => {
    expect(plain(quickSummary([pads, oil]))).toBe('Робота від 1 150 ₴, близько 1 год 15 хв');
    expect(plain(quickSummary([inspection]))).toBe('Огляд безкоштовний, близько 20 хв');
  });
});
