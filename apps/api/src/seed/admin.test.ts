import { describe, expect, it } from 'vitest';
import { FakePrisma } from '../../test/fake-prisma';
import { verifyPassword } from '../auth/password';
import { adminFromEnv, LOCAL_ADMIN, seedAdmin } from './admin';

describe('Сід адміністратора', () => {
  it('поза production без змінних — локальний admin@autohex.local; у production без змінних — нікого', () => {
    expect(adminFromEnv({ NODE_ENV: 'test' })).toEqual(LOCAL_ADMIN);
    expect(adminFromEnv({ NODE_ENV: 'production' })).toBeNull();
    expect(
      adminFromEnv({
        NODE_ENV: 'production',
        ADMIN_EMAIL: ' Owner@AutoHex.com.ua ',
        ADMIN_PASSWORD: 'p',
        ADMIN_NAME: 'Ігор',
      }),
    ).toEqual({ email: 'owner@autohex.com.ua', password: 'p', name: 'Ігор' });
  });

  it('AC-M4-07 ідемпотентний: повторний сід не змінює хеш; новий ADMIN_PASSWORD — новий хеш і закриті сесії', async () => {
    const db = new FakePrisma();
    const env = { ADMIN_EMAIL: 'admin@autohex.local', ADMIN_PASSWORD: 'first-pass' };
    await seedAdmin(db, env);
    const [user] = [...db.users.values()];
    expect(user?.role).toBe('ADMIN');
    expect(user?.passwordHash).not.toContain('first-pass');
    const firstHash = user?.passwordHash;

    await seedAdmin(db, env);
    expect(db.users.size).toBe(1);
    expect(user?.passwordHash).toBe(firstHash);

    await db.session.create({
      data: { userId: user?.id ?? '', tokenHash: 'h', expiresAt: new Date(Date.now() + 1000) },
    });
    await seedAdmin(db, { ...env, ADMIN_PASSWORD: 'second-pass' });
    expect(await verifyPassword('second-pass', user?.passwordHash ?? '')).toBe(true);
    expect(db.sessions.size).toBe(0);
  });
});
