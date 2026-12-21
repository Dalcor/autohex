import { describe, expect, it } from 'vitest';
import { authMessages, loginSchema } from './auth';

describe('loginSchema', () => {
  it('нормалізує email: без пробілів по краях, у нижньому регістрі', () => {
    expect(loginSchema.parse({ email: '  Admin@AutoHex.Local ', password: 'x' })).toEqual({
      email: 'admin@autohex.local',
      password: 'x',
    });
  });

  it('порожні поля — людські тексти під кожним полем', () => {
    const r = loginSchema.safeParse({ email: ' ', password: '' });
    expect(r.success).toBe(false);
    const byField = Object.fromEntries(r.error?.issues.map((i) => [i.path[0], i.message]) ?? []);
    expect(byField).toEqual({
      email: authMessages.emailRequired,
      password: authMessages.passwordRequired,
    });
  });

  it('email без @ — підказка формату; відсутні поля — ті самі тексти, що й порожні', () => {
    expect(loginSchema.safeParse({ email: 'admin', password: 'x' }).error?.issues[0]?.message).toBe(
      authMessages.emailFormat,
    );
    const missing = loginSchema.safeParse({});
    expect(missing.error?.issues.map((i) => i.message)).toEqual([
      authMessages.emailRequired,
      authMessages.passwordRequired,
    ]);
  });
});
