import { describe, expect, it } from 'vitest';
import { resolveSiteUrl } from './site-url';

describe('resolveSiteUrl', () => {
  it('D-722 WEB_PORT з команди перемагає NEXT_PUBLIC_SITE_URL з .env.local (ізоляція worktree)', () => {
    expect(
      resolveSiteUrl({ WEB_PORT: '3110', NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' }).href,
    ).toBe('http://localhost:3110/');
  });

  it('D-722 NEXT_PUBLIC_SITE_URL перемагає адресу Vercel; кінцевий слеш і пробіли відкидаються', () => {
    expect(
      resolveSiteUrl({
        NEXT_PUBLIC_SITE_URL: ' https://autohex.com.ua/ ',
        VERCEL_PROJECT_PRODUCTION_URL: 'autohex.vercel.app',
      }).href,
    ).toBe('https://autohex.com.ua/');
  });

  it('D-722 на Vercel без NEXT_PUBLIC_SITE_URL — https://<VERCEL_PROJECT_PRODUCTION_URL>', () => {
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'autohex.vercel.app' }).href).toBe(
      'https://autohex.vercel.app/',
    );
  });

  it('D-722 без змінних — http://localhost:3000', () => {
    expect(resolveSiteUrl({}).href).toBe('http://localhost:3000/');
  });

  it('D-722 production-деплой Vercel без адреси сайту падає з поясненням, а не підставляє localhost', () => {
    expect(() => resolveSiteUrl({ VERCEL_ENV: 'production' })).toThrow(/NEXT_PUBLIC_SITE_URL/);
    expect(
      resolveSiteUrl({
        VERCEL_ENV: 'production',
        VERCEL_PROJECT_PRODUCTION_URL: 'autohex.vercel.app',
      }).href,
    ).toBe('https://autohex.vercel.app/');
  });
});
