import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { AdminBookingsController } from './admin-bookings.controller';
import { AdminBookingsService } from './admin-bookings.service';

/**
 * M5 «Адмінка: заявки». Слоти й події заявок — з M3 (`SlotsService` для перенесення часу,
 * `BookingEvents` для події зміни статусу).
 */
@Module({
  imports: [BookingsModule],
  controllers: [AdminBookingsController],
  providers: [AdminBookingsService],
})
export class AdminBookingsModule {}
