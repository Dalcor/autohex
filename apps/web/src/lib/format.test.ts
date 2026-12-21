import { describe, expect, it } from 'vitest';
import { formatUAH } from './format';

describe('formatUAH', () => {
  it('форматує тисячі з вузьким нерозривним пробілом і знаком гривні', () => {
    expect(formatUAH(1200)).toBe('1 200 ₴');
  });

  it('додає «від» для ціни-діапазону', () => {
    expect(formatUAH(450, { from: true })).toBe('від 450 ₴');
  });
});
