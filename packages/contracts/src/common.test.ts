import { describe, expect, it } from 'vitest';
import { uaPhoneSchema } from './common';

describe('uaPhoneSchema', () => {
  it('приймає номер з пробілами і дужками та нормалізує його', () => {
    expect(uaPhoneSchema.parse('+380 (67) 123-45-67')).toBe('+380671234567');
  });

  it('відхиляє номер без коду країни з людським повідомленням', () => {
    const r = uaPhoneSchema.safeParse('0671234567');
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain('+380');
  });
});
