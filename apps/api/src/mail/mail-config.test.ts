import { NestFactory } from '@nestjs/core';
import { afterEach, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { startupErrorMessage } from '../startup-error';
import {
  MailConfigError,
  MISSING_MAIL_FROM,
  MISSING_RESEND_KEY,
  MOCK_IN_PRODUCTION,
  resolveMailConfig,
} from './mail-config';

describe('Налаштування пошти (D-607)', () => {
  it('AC-M6-04 MAIL_PROVIDER=real без RESEND_API_KEY — помилка «MAIL_PROVIDER=real потребує RESEND_API_KEY»', () => {
    expect(() =>
      resolveMailConfig({ MAIL_PROVIDER: 'real', MAIL_FROM: 'AutoHex <a@b.ua>' }),
    ).toThrow(new MailConfigError('MAIL_PROVIDER=real потребує RESEND_API_KEY'));
    expect(MISSING_RESEND_KEY).toBe('MAIL_PROVIDER=real потребує RESEND_API_KEY');
    // Порожній рядок з .env — те саме, що не задано.
    expect(() => resolveMailConfig({ MAIL_PROVIDER: 'real', RESEND_API_KEY: '  ' })).toThrow(
      MISSING_RESEND_KEY,
    );
  });

  it('real з ключем без MAIL_FROM не стартує; з обома — Resend', () => {
    expect(() => resolveMailConfig({ MAIL_PROVIDER: 'real', RESEND_API_KEY: 're_x' })).toThrow(
      MISSING_MAIL_FROM,
    );
    expect(
      resolveMailConfig({
        MAIL_PROVIDER: 'real',
        RESEND_API_KEY: ' re_x ',
        MAIL_FROM: 'AutoHex <no-reply@autohex.ua>',
        NODE_ENV: 'production',
      }),
    ).toEqual({ provider: 'real', apiKey: 're_x', from: 'AutoHex <no-reply@autohex.ua>' });
  });

  it('mock — за замовчуванням поза production; у production mock і незадане значення зупиняють старт', () => {
    expect(resolveMailConfig({})).toEqual({ provider: 'mock' });
    expect(resolveMailConfig({ MAIL_PROVIDER: 'mock', NODE_ENV: 'test' })).toEqual({
      provider: 'mock',
    });
    expect(() => resolveMailConfig({ MAIL_PROVIDER: 'mock', NODE_ENV: 'production' })).toThrow(
      MOCK_IN_PRODUCTION,
    );
    expect(() => resolveMailConfig({ NODE_ENV: 'production' })).toThrow(MOCK_IN_PRODUCTION);
    expect(() => resolveMailConfig({ MAIL_PROVIDER: 'smtp' })).toThrow(MailConfigError);
  });

  describe('старт API', () => {
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
    });

    it('AC-M6-04 застосунок не створюється, а в лог іде «MAIL_PROVIDER=real потребує RESEND_API_KEY»', async () => {
      process.env.MAIL_PROVIDER = 'real';
      process.env.RESEND_API_KEY = '';
      process.env.MAIL_FROM = 'AutoHex <no-reply@autohex.ua>';
      // Ті самі параметри, що в main.ts: помилка доходить до bootstrap, той пише її в лог і завершує процес.
      const error = await NestFactory.create(AppModule.forRoot({ testSupport: false }), {
        bodyParser: false,
        abortOnError: false,
        logger: false,
      }).then(
        () => null,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(MailConfigError);
      expect(startupErrorMessage(error)).toBe(
        'API не запущено: MAIL_PROVIDER=real потребує RESEND_API_KEY',
      );
    });
  });
});
