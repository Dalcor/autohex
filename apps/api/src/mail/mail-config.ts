import { ConfigError } from '../common/config-error';

/**
 * Налаштування пошти з env за D-607:
 * - `MAIL_PROVIDER=real` — Resend; без `RESEND_API_KEY` або `MAIL_FROM` API не стартує (AC-M6-04);
 * - `MAIL_PROVIDER=mock` (або не задано) — лише розробка й тести; у `NODE_ENV=production` старт зупиняється,
 *   бо філія інакше тихо не дізнається про заявки.
 */
export type MailConfig = { provider: 'mock' } | { provider: 'real'; apiKey: string; from: string };

/** Текст помилки старту без ключа — дослівно з AC-M6-04. */
export const MISSING_RESEND_KEY = 'MAIL_PROVIDER=real потребує RESEND_API_KEY';
export const MISSING_MAIL_FROM =
  'MAIL_PROVIDER=real потребує MAIL_FROM, напр. "AutoHex <no-reply@ваш-домен>"';
export const MOCK_IN_PRODUCTION =
  'MAIL_PROVIDER=mock не можна в production: задайте MAIL_PROVIDER=real і RESEND_API_KEY (docs/setup.md, D-607)';

/** Помилка налаштувань пошти, через яку API не стартує (main.ts пише її в лог і завершує процес). */
export class MailConfigError extends ConfigError {
  override readonly name = 'MailConfigError';
}

export function resolveMailConfig(
  env: Record<string, string | undefined> = process.env,
): MailConfig {
  const provider = (env.MAIL_PROVIDER ?? '').trim() || 'mock';
  if (provider === 'real') {
    const apiKey = env.RESEND_API_KEY?.trim();
    if (!apiKey) throw new MailConfigError(MISSING_RESEND_KEY);
    const from = env.MAIL_FROM?.trim();
    if (!from) throw new MailConfigError(MISSING_MAIL_FROM);
    return { provider: 'real', apiKey, from };
  }
  if (provider !== 'mock') {
    throw new MailConfigError(`MAIL_PROVIDER має бути mock або real, отримано «${provider}»`);
  }
  if (env.NODE_ENV === 'production') throw new MailConfigError(MOCK_IN_PRODUCTION);
  return { provider: 'mock' };
}
