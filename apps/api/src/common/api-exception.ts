import { apiMessages, type ApiError, type ApiErrorCode } from '@autohex/contracts';
import { HttpException } from '@nestjs/common';

/** HTTP-статус для кожного коду ApiError (docs/spec.md, 0.2). */
export const statusByCode: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/**
 * Єдиний спосіб повернути помилку з API. `message` бачить клієнт — лише українською,
 * без технічних деталей (їх пишемо в лог).
 */
export class ApiException extends HttpException {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(fields ? { code, message, fields } : { code, message }, statusByCode[code]);
  }

  toBody(): ApiError {
    return this.getResponse() as ApiError;
  }

  static validation(fields: Record<string, string>, message: string = apiMessages.validation) {
    return new ApiException('VALIDATION_ERROR', message, fields);
  }

  static notFound(message: string = apiMessages.notFound) {
    return new ApiException('NOT_FOUND', message);
  }

  static conflict(message: string = apiMessages.conflict) {
    return new ApiException('CONFLICT', message);
  }

  static unauthorized(message: string = apiMessages.unauthorized) {
    return new ApiException('UNAUTHORIZED', message);
  }

  static forbidden(message: string = apiMessages.forbidden) {
    return new ApiException('FORBIDDEN', message);
  }

  static rateLimited(message: string = apiMessages.rateLimited) {
    return new ApiException('RATE_LIMITED', message);
  }
}
