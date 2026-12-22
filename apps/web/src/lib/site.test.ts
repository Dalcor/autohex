import { describe, expect, it } from 'vitest';
import { pluralUk } from './site';

describe('pluralUk', () => {
  const forms = ['філія', 'філії', 'філій'] as const;
  it.each([
    [1, 'філія'],
    [3, 'філії'],
    [5, 'філій'],
    [11, 'філій'],
    [21, 'філія'],
    [22, 'філії'],
    [14, 'філій'],
  ])('%i → %s', (n, expected) => {
    expect(pluralUk(n, forms)).toBe(expected);
  });
});
