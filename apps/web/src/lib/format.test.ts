import { describe, expect, it } from 'vitest';
import { formatUAH } from './format';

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
