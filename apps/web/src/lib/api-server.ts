import { TEST_NOW_HEADER } from '@autohex/contracts';
import { headers } from 'next/headers';
import { ApiRequestError, readApiResponse } from './api';
import { apiMessages } from '@autohex/contracts';

/** Адреса API для запитів із сервера Next (не через rewrite). */
export function apiUrl(): string {
  return (process.env.API_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`).replace(
    /\/+$/,
    '',
  );
}

/**
 * fetch до API з Server Components. Помилки — ApiRequestError, як у apiFetch.
 * У e2e (E2E_FORWARD_TEST_NOW=1) передає далі заголовок x-test-now зі сторінкового запиту,
 * щоб сервер Next бачив той самий зафіксований «зараз», що й браузер.
 */
export async function serverApiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const h = new Headers(init.headers);
  h.set('accept', 'application/json');
  if (process.env.E2E_FORWARD_TEST_NOW === '1') {
    const now = (await headers()).get(TEST_NOW_HEADER);
    if (now) h.set(TEST_NOW_HEADER, now);
  }
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}${path}`, { cache: 'no-store', ...init, headers: h });
  } catch (cause) {
    console.error('serverApiFetch: API недоступний', path, cause);
    throw new ApiRequestError('NETWORK', apiMessages.network, 0);
  }
  return readApiResponse<T>(res, path);
}
