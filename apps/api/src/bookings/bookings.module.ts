import { Module } from '@nestjs/common';
import { BookingEvents } from './booking-events';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { SlotsController } from './slots.controller';
import { SlotsService } from './slots.service';

/**
 * M3 «Онлайн-запис»: слоти філії, створення заявки, сторінка успіху.
 * `BookingEvents` експортується для M6 (листи на подію «заявку створено»), `SlotsService` — для M5
 * (перенесення часу перевіряє місткість так само).
 */
@Module({
  controllers: [SlotsController, BookingsController],
  providers: [SlotsService, BookingsService, BookingEvents],
  exports: [SlotsService, BookingEvents],
})
export class BookingsModule {}
