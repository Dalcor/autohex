import { describe, expect, it } from 'vitest';
import { formatDuration, formatServicePrice, formatUAH } from './format';

describe('formatUAH', () => {
  it('групує тисячі нерозривним пробілом, ₴ — через вузький нерозривний', () => {
    expect(formatUAH(1200)).toBe('1 200 ₴');
    expect(formatUAH(12500)).toBe('12 500 ₴');
  });

  it('не групує сотні', () => {
    expect(formatUAH(900)).toBe('900 ₴');
  });

  it('додає «від» для ціни-діапазону', () => {
    expect(formatUAH(450, { from: true })).toBe('від 450 ₴');
  });
});

describe('formatServicePrice', () => {
  it('AC-M1-01 ціна послуги: «1 200 ₴», «від 450 ₴» або «безкоштовно» для 0', () => {
    expect(formatServicePrice({ priceType: 'FIXED', priceUah: 1200 })).toBe('1 200 ₴');
    expect(formatServicePrice({ priceType: 'FROM', priceUah: 450 })).toBe('від 450 ₴');
    expect(formatServicePrice({ priceType: 'FROM', priceUah: 4500 })).toBe('від 4 500 ₴');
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
