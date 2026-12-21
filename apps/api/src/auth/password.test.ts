import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('Паролі — scrypt (D-011)', () => {
  it('AC-M4-07 хеш не містить пароля, має сіль 16 байт і N=2^15; дві сіли — два різні хеші', async () => {
    const a = await hashPassword('admin-local-only');
    const b = await hashPassword('admin-local-only');
    expect(a).not.toContain('admin-local-only');
    expect(a).not.toBe(b);
    const [prefix, n, r, p, salt] = a.split('$');
    expect([prefix, n, r, p]).toEqual(['scrypt', String(2 ** 15), '8', '1']);
    expect(Buffer.from(salt ?? '', 'base64')).toHaveLength(16);
  });

  it('правильний пароль збігається, хибний і зіпсований хеш — ні', async () => {
    const hash = await hashPassword('Пароль з ґ і ї');
    expect(await verifyPassword('Пароль з ґ і ї', hash)).toBe(true);
    expect(await verifyPassword('пароль з ґ і ї', hash)).toBe(false);
    expect(await verifyPassword('x', 'admin-local-only')).toBe(false);
    expect(await verifyPassword('x', 'scrypt$1$1$1$$')).toBe(false);
    expect(await verifyPassword('x', hash.replace(/\$[^$]+$/, '$AAAA'))).toBe(false);
  });
});
