import { apiMessages, type ApiError, type ApiErrorCode } from '@autohex/contracts';
import { HttpException } from '@nestjs/common';
import { ApiException } from './api-exception';

export type ApiErrorResponse = { status: number; body: ApiError };

/** Помилка body-parser (express): має `type` на кшталт `entity.parse.failed` і 4xx-статус. */
function isBodyParserError(e: unknown): e is { type: string; status: number } {
  return (
    typeof e === 'object' &&
    e !== null &&
    typeof (e as { type?: unknown }).type === 'string' &&
    typeof (e as { status?: unknown }).status === 'number'
  );
}

const codeByStatus: Partial<Record<number, ApiErrorCode>> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'RATE_LIMITED',
};

const messageByCode: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: apiMessages.validation,
  UNAUTHORIZED: apiMessages.unauthorized,
  FORBIDDEN: apiMessages.forbidden,
  NOT_FOUND: apiMessages.notFound,
  CONFLICT: apiMessages.conflict,
  RATE_LIMITED: apiMessages.rateLimited,
  INTERNAL: apiMessages.internal,
};

/**
 * Перетворює будь-яку помилку на ApiError. Тексти стандартних помилок Nest/express
 * («Cannot GET /x», «Unexpected token») клієнту не віддаємо — лише людський текст.
 */
export function toApiError(exception: unknown): ApiErrorResponse {
  if (exception instanceof ApiException) {
    return { status: exception.getStatus(), body: exception.toBody() };
  }
  if (isBodyParserError(exception) && exception.status >= 400 && exception.status < 500) {
    // 413 (entity.too.large) — окремий текст: «не вдалося прочитати» тут вводило б в оману.
    const message =
      exception.type === 'entity.too.large' ? apiMessages.tooLarge : apiMessages.badJson;
    return { status: 400, body: { code: 'VALIDATION_ERROR', message, fields: {} } };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const code = codeByStatus[status] ?? (status < 500 ? 'VALIDATION_ERROR' : 'INTERNAL');
    const body: ApiError = { code, message: messageByCode[code] };
    if (code === 'VALIDATION_ERROR') body.fields = {};
    return { status: code === 'INTERNAL' ? 500 : status, body };
  }
  return { status: 500, body: { code: 'INTERNAL', message: apiMessages.internal } };
}
