import { describe, expect, it } from 'vitest';
import { formatDuration, formatServicePrice, formatUAH, keepShortWords } from './format';

describe('formatUAH', () => {
  it('групує тисячі нерозривним пробілом, ₴ — через вузький нерозривний', () => {
    expect(formatUAH(1200)).toBe('1 200 ₴');
    expect(formatUAH(12500)).toBe('12 500 ₴');
  });

  it('не групує сотні', () => {
    expect(formatUAH(900)).toBe('900 ₴');
  });

  it('додає «від» для ціни-діапазону', () => {
    expect(formatUAH(450, { from: true })).toBe('від 450 ₴');
  });
});

/** Нерозривний пробіл між тисячами і вузький нерозривний перед «₴» — як у formatUAH. */
const uah = (text: string) => text.replace(/(\d) (\d)/g, '$1\u00a0$2').replace(/ ₴/g, '\u202f₴');

describe('formatServicePrice', () => {
  it('AC-M1-01 ціна послуги: «1 200 ₴», «від 450 ₴» або «безкоштовно» для 0', () => {
    expect(formatServicePrice({ priceType: 'FIXED', priceUah: 1200 })).toBe(uah('1 200 ₴'));
    expect(formatServicePrice({ priceType: 'FROM', priceUah: 450 })).toBe(uah('від 450 ₴'));
    expect(formatServicePrice({ priceType: 'FROM', priceUah: 4500 })).toBe(uah('від 4 500 ₴'));
    expect(formatServicePrice({ priceType: 'FIXED', priceUah: 0 })).toBe('безкоштовно');
    expect(formatServicePrice({ priceType: 'FROM', priceUah: 0 })).toBe('безкоштовно');
  });
});

describe('formatDuration', () => {
  it('хвилини, години і години з хвилинами', () => {
    expect(formatDuration(20)).toBe('20 хв');
    expect(formatDuration(60)).toBe('1 год');
    expect(formatDuration(75)).toBe('1 год 15 хв');
    expect(formatDuration(480)).toBe('8 год');
  });
});

describe('keepShortWords', () => {
  it('після «і», «в», «з» — нерозривний пробіл', () => {
    expect(keepShortWords('Заміна оливи і масляного фільтра')).toBe(
      'Заміна оливи і масляного фільтра',
    );
    expect(keepShortWords('Заміна дисків і колодок (одна вісь)')).toContain('і колодок');
  });
});
