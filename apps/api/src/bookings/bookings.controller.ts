import {
  createBookingSchema,
  IDEMPOTENCY_KEY_HEADER,
  type CreateBooking,
  type CreateBookingResponse,
  type PublicBooking,
} from '@autohex/contracts';
import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { byBodyPhone, byIp, RateLimit, RateLimitGuard } from '../rate-limit/rate-limit';
import { BookingsService } from './bookings.service';

const HOUR = 60 * 60 * 1000;

/** Онлайн-запис без реєстрації (docs/spec.md, M3 «API»). */
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  /** Ліміти (docs/spec.md, 0.5): 5 на годину з IP і 3 на годину на номер телефону. */
  @Post()
  @HttpCode(201)
  @UseGuards(RateLimitGuard)
  @RateLimit(
    { name: 'bookings-ip', limit: 5, windowMs: HOUR, key: byIp },
    { name: 'bookings-phone', limit: 3, windowMs: HOUR, key: byBodyPhone('customer', 'phone') },
  )
  create(
    @Body(new ZodValidationPipe(createBookingSchema)) body: CreateBooking,
    @Headers(IDEMPOTENCY_KEY_HEADER) idempotencyKey?: string,
  ): Promise<CreateBookingResponse> {
    return this.bookings.create(body, idempotencyKey);
  }

  @Get('public/:token')
  @Header('cache-control', 'no-store')
  get(@Param('token') token: string): Promise<PublicBooking> {
    return this.bookings.getPublic(token);
  }

  /** .ics для «Додати в календар»: на телефоні відкривається застосунок календаря (AC-M3-16). */
  @Get('public/:token/calendar.ics')
  async calendar(@Param('token') token: string, @Res() res: Response): Promise<void> {
    const { filename, body } = await this.bookings.calendar(token);
    res
      .status(200)
      .set({
        'content-type': 'text/calendar; charset=utf-8',
        'content-disposition': `attachment; filename="${filename}"`,
        'cache-control': 'no-store',
      })
      .send(body);
  }
}
