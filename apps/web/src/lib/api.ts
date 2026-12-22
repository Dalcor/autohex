import { apiErrorSchema, apiMessages, type ApiErrorCode } from '@autohex/contracts';

/** Код помилки на клієнті: коди ApiError + NETWORK, коли сервер недосяжний. */
export type ClientErrorCode = ApiErrorCode | 'NETWORK';

/**
 * Помилка запиту до API. `message` — уже людський текст українською: його можна
 * показувати клієнту як є. `status` = 0 для мережевих помилок.
 */
export class ApiRequestError extends Error {
  readonly code: ClientErrorCode;
  readonly status: number;
  readonly fields: Record<string, string>;

  constructor(
    code: ClientErrorCode,
    message: string,
    status: number,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

/** Базовий шлях API в браузері: rewrite у next.config.ts веде його на API_URL. */
export const API_BASE = '/api';

/**
 * fetch до API через `/api/*` (той самий origin). Повертає розібраний JSON;
 * будь-яку помилку перетворює на ApiRequestError з людським `message`.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  headers.set('accept', 'application/json');

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { credentials: 'same-origin', ...init, headers });
  } catch (cause) {
    console.error('apiFetch: мережа недоступна', path, cause);
    throw new ApiRequestError('NETWORK', apiMessages.network, 0);
  }

  return readApiResponse<T>(res, path);
}

/**
 * Розбирає відповідь API: успіх → JSON, помилка → ApiRequestError з людським текстом.
 * Спільне для apiFetch (браузер) і serverApiFetch (Server Components).
 */
export async function readApiResponse<T>(res: Response, path: string): Promise<T> {
  if (res.status === 204) return undefined as T;

  let body: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (res.ok) return body as T;

  const parsed = apiErrorSchema.safeParse(body);
  if (parsed.success) {
    // Тексти 5xx не показуємо як є: проксі може віддати свій; беремо стандартний.
    const message = res.status >= 500 ? apiMessages.internal : parsed.data.message;
    throw new ApiRequestError(parsed.data.code, message, res.status, parsed.data.fields ?? {});
  }
  console.error('apiFetch: відповідь не у форматі ApiError', path, res.status);
  // Проксі без доступу до API (Next rewrite) відповідає 5xx не у форматі ApiError.
  throw new ApiRequestError(
    res.status >= 500 ? 'INTERNAL' : 'VALIDATION_ERROR',
    apiMessages.internal,
    res.status,
  );
}

/**
 * Текст для помилки завантаження даних на місці блоку (AC-M0-03): мережа — про інтернет,
 * збій сервера — `serverFailed` (за замовчуванням «Не вдалося завантажити дані…»), інакше — текст з API.
 */
export function loadErrorMessage(
  error: unknown,
  serverFailed: string = apiMessages.loadFailed,
): string {
  if (error instanceof ApiRequestError) {
    if (error.code === 'NETWORK') return apiMessages.network;
    if (error.status >= 500 || error.code === 'INTERNAL') return serverFailed;
    return error.message;
  }
  return serverFailed;
}
