import { apiMessages } from '@autohex/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, ApiRequestError, loadErrorMessage } from './api';

function mockFetch(impl: (input: string, init?: RequestInit) => Promise<Response>) {
  const fn = vi.fn(impl);
  vi.stubGlobal('fetch', fn);
  return fn;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('apiFetch', () => {
  it('ходить на /api/* того самого origin і повертає JSON', async () => {
    const fetchFn = mockFetch(async () => json(200, { status: 'ok', db: 'up' }));
    await expect(apiFetch('/health')).resolves.toEqual({ status: 'ok', db: 'up' });
    expect(fetchFn.mock.calls[0]?.[0]).toBe('/api/health');
  });

  it('тіло → JSON з content-type', async () => {
    const fetchFn = mockFetch(async () => json(201, { id: 1 }));
    await apiFetch('/bookings', { method: 'POST', body: JSON.stringify({ a: 1 }) });
    const init = fetchFn.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).get('content-type')).toBe('application/json');
  });

  it('AC-M0-05 ApiError з полями → ApiRequestError з message і fields', async () => {
    mockFetch(async () =>
      json(400, {
        code: 'VALIDATION_ERROR',
        message: 'Перевірте поля',
        fields: { name: 'Вкажіть ім’я' },
      }),
    );
    const err = await apiFetch('/bookings').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: 'Перевірте поля',
      fields: { name: 'Вкажіть ім’я' },
    });
  });

  it('мережа недоступна → NETWORK з людським текстом', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(apiFetch('/health')).rejects.toMatchObject({
      code: 'NETWORK',
      status: 0,
      message: apiMessages.network,
    });
  });

  it('5xx не у форматі ApiError (HTML проксі) → INTERNAL зі стандартним текстом', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockFetch(async () => new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(apiFetch('/health')).rejects.toMatchObject({
      code: 'INTERNAL',
      message: apiMessages.internal,
    });
  });

  it('204 → undefined', async () => {
    mockFetch(async () => new Response(null, { status: 204 }));
    await expect(apiFetch('/x', { method: 'DELETE' })).resolves.toBeUndefined();
  });
});

describe('loadErrorMessage', () => {
  it('AC-M0-03 500 → «Не вдалося завантажити дані. Спробуйте ще раз.»', () => {
    expect(loadErrorMessage(new ApiRequestError('INTERNAL', 'x', 500))).toBe(
      'Не вдалося завантажити дані. Спробуйте ще раз.',
    );
  });

  it('мережа → про інтернет; 4xx → текст сервера; невідоме → стандартний', () => {
    expect(loadErrorMessage(new ApiRequestError('NETWORK', 'x', 0))).toBe(apiMessages.network);
    expect(loadErrorMessage(new ApiRequestError('NOT_FOUND', 'Філії немає', 404))).toBe(
      'Філії немає',
    );
    expect(loadErrorMessage(new Error('boom'))).toBe(apiMessages.loadFailed);
  });
});
