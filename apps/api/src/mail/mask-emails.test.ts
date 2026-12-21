import { describe, expect, it } from 'vitest';
import { maskEmails } from './mask-emails';

describe('maskEmails (D-660)', () => {
  it('ховає локальну частину адрес у тексті логу', () => {
    expect(maskEmails('olena@gmail.com')).toBe('o***@gmail.com');
    expect(maskEmails('Resend відповів 422: {"message":"Invalid `to`: bad@x.ua"}')).toBe(
      'Resend відповів 422: {"message":"Invalid `to`: b***@x.ua"}',
    );
    expect(maskEmails('без адрес')).toBe('без адрес');
  });
});
