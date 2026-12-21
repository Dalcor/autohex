import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Хеш паролів — scrypt з node:crypto (docs/spec.md 0.5, D-011): сіль 16 байт, N=2^15, r=8, p=1, ключ 64 байти.
 * Формат рядка: `scrypt$N$r$p$<сіль base64>$<хеш base64>` — параметри зберігаються разом з хешем,
 * тож їх можна посилити згодом без міграції старих хешів.
 */
const N = 2 ** 15;
const R = 8;
const P = 1;
const KEY_LEN = 64;
const SALT_LEN = 16;
const PREFIX = 'scrypt';

/** scrypt потребує 128·N·r байт; запас удвічі, бо стандартний maxmem (32 МБ) якраз упирається в N=2^15. */
const maxmem = (n: number, r: number) => 256 * n * r;

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  const options: ScryptOptions = { N: n, r, p, maxmem: maxmem(n, r) };
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEY_LEN, options, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const key = await derive(password, salt, N, R, P);
  return [PREFIX, N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

/** Порівняння за сталий час. Будь-який зіпсований рядок хеша — просто «не збігається». */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== PREFIX) return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  if (!n || !r || !p || n > 2 ** 20 || r > 32 || p > 16) return false;
  const salt = Buffer.from(parts[4] ?? '', 'base64');
  const expected = Buffer.from(parts[5] ?? '', 'base64');
  if (!salt.length || expected.length !== KEY_LEN) return false;
  const actual = await derive(password, salt, n, r, p);
  return timingSafeEqual(actual, expected);
}

/**
 * Хеш, з яким порівнюємо пароль, коли користувача з таким email немає: відповідь займає стільки ж часу,
 * що й хибний пароль, і за часом не вгадати, які email зареєстровані.
 */
let dummyHash: Promise<string> | undefined;
export function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  return dummyHash;
}
