import { describe, expect, it } from 'vitest';
import { FakePrisma } from '../../test/fake-prisma';
import { verifyPassword } from '../auth/password';
import {
  adminFromEnv,
  isLocalDatabase,
  LOCAL_ADMIN,
  seedAdmin,
  UnsafeAdminSeedError,
} from './admin';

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

  it('публічний пароль у production або в нелокальній базі → зрозуміла помилка, у БД нічого не пишеться', async () => {
    const remote = 'postgresql://u:p@dpg-abc.frankfurt-postgres.render.com:5432/autohex';
    const cases = [
      {
        NODE_ENV: 'production',
        ADMIN_EMAIL: 'admin@autohex.local',
        ADMIN_PASSWORD: LOCAL_ADMIN.password,
      },
      {
        DATABASE_URL: remote,
        ADMIN_EMAIL: 'owner@autohex.ua',
        ADMIN_PASSWORD: LOCAL_ADMIN.password,
      },
      // Без змінних у нелокальній базі локальні значення не підставляються.
      { DATABASE_URL: remote },
    ];
    for (const env of cases) {
      expect(() => adminFromEnv(env)).toThrow(UnsafeAdminSeedError);
      const db = new FakePrisma();
      await expect(seedAdmin(db, env)).rejects.toThrow(/ADMIN_PASSWORD.*docs\/setup\.md/);
      expect(db.users.size).toBe(0);
    }
    // Власний пароль — можна і в продакшн, і в нелокальну базу.
    expect(
      adminFromEnv({
        NODE_ENV: 'production',
        DATABASE_URL: remote,
        ADMIN_EMAIL: 'o@a.ua',
        ADMIN_PASSWORD: 'Long-Random-Pass-91',
      }),
    ).toEqual({ email: 'o@a.ua', password: 'Long-Random-Pass-91', name: LOCAL_ADMIN.name });
  });

  it('локальна база — docker compose, CI, без URL; хмарна — ні', () => {
    expect(isLocalDatabase('postgresql://autohex:autohex@localhost:5432/autohex_test')).toBe(true);
    expect(isLocalDatabase('postgresql://a:b@127.0.0.1/x')).toBe(true);
    expect(isLocalDatabase(undefined)).toBe(true);
    expect(isLocalDatabase('postgresql://a:b@ep-cool.eu-central-1.aws.neon.tech/db')).toBe(false);
    expect(isLocalDatabase('not a url')).toBe(false);
  });
});
