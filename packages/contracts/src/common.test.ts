import { describe, expect, it } from 'vitest';
import { apiErrorSchema, uaPhoneSchema } from './common';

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

describe('apiErrorSchema', () => {
  it('приймає помилку валідації з полями і відхиляє невідомий код', () => {
    expect(
      apiErrorSchema.safeParse({ code: 'VALIDATION_ERROR', message: 'x', fields: { name: 'y' } })
        .success,
    ).toBe(true);
    expect(apiErrorSchema.safeParse({ code: 'TEAPOT', message: 'x' }).success).toBe(false);
  });
});
