import { Injectable, PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ApiException } from './api-exception';

/** Ключ для помилок, що стосуються всього тіла, а не окремого поля (напр. тіло — не об’єкт). */
export const FORM_FIELD = '_form';

/** Zod issues → { 'car.year': 'текст' }; для кожного поля — перша помилка. */
export function zodIssuesToFields(issues: readonly z.core.$ZodIssue[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length ? issue.path.map(String).join('.') : FORM_FIELD;
    fields[key] ??= issue.message;
  }
  return fields;
}

/**
 * Валідація тіла/квері Zod-схемою з @autohex/contracts.
 * Використання: `@Body(new ZodValidationPipe(createBookingSchema)) body: CreateBooking`.
 * Невалідні дані → 400 ApiError `VALIDATION_ERROR` з `fields` (AC-M0-05).
 */
@Injectable()
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw ApiException.validation(zodIssuesToFields(result.error.issues));
  }
}
