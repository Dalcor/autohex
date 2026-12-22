import { describe, expect, it } from 'vitest';
import { MISSING_WEB_ORIGIN, resolveWebOrigin } from './configure-app';

describe('resolveWebOrigin', () => {
  it('явний WEB_PORT з команди перемагає WEB_ORIGIN з apps/api/.env', () => {
    expect(resolveWebOrigin({ WEB_PORT: '3101', WEB_ORIGIN: 'http://localhost:3000' })).toBe(
      'http://localhost:3101',
    );
  });

  it('без WEB_PORT — WEB_ORIGIN (production), інакше localhost:3000', () => {
    expect(resolveWebOrigin({ WEB_ORIGIN: 'https://autohex.com.ua' })).toBe(
      'https://autohex.com.ua',
    );
    expect(resolveWebOrigin({})).toBe('http://localhost:3000');
  });

  it('кінцевий «/» і пробіли відкидаються — посилання в листах без «//admin»', () => {
    expect(resolveWebOrigin({ WEB_ORIGIN: ' https://autohex.com.ua/ ' })).toBe(
      'https://autohex.com.ua',
    );
    expect(resolveWebOrigin({ WEB_ORIGIN: 'https://autohex.com.ua//' })).toBe(
      'https://autohex.com.ua',
    );
  });

  it('у production без WEB_ORIGIN API не стартує (D-658)', () => {
    expect(() => resolveWebOrigin({ NODE_ENV: 'production' })).toThrow(MISSING_WEB_ORIGIN);
    expect(() => resolveWebOrigin({ NODE_ENV: 'production', WEB_ORIGIN: '  ' })).toThrow(
      MISSING_WEB_ORIGIN,
    );
    expect(resolveWebOrigin({ NODE_ENV: 'production', WEB_ORIGIN: 'https://a.ua' })).toBe(
      'https://a.ua',
    );
  });
});
