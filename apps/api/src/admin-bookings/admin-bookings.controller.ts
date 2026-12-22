import {
  adminBookingsQuerySchema,
  changeBookingStatusSchema,
  updateAdminBookingSchema,
  type AdminBooking,
  type AdminBookingList,
  type AdminBookingsQuery,
  type AuthUser,
  type ChangeBookingStatus,
  type UpdateAdminBooking,
} from '@autohex/contracts';
import { Body, Controller, Get, Header, Param, Patch, Query } from '@nestjs/common';
import { CurrentAdmin } from '../auth/admin-guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AdminBookingsService } from './admin-bookings.service';

/**
 * Заявки в адмінці (docs/spec.md, M5 «API»). Захищено AdminAuthMiddleware на `/admin/*` (D-402):
 * без сесії — 401, не адміністратор — 403. Відповіді не кешуються: телефони клієнтів.
 */
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(private readonly bookings: AdminBookingsService) {}

  @Get()
  @Header('cache-control', 'no-store')
  list(
    @Query(new ZodValidationPipe(adminBookingsQuerySchema)) query: AdminBookingsQuery,
  ): Promise<AdminBookingList> {
    return this.bookings.list(query);
  }

  @Get(':id')
  @Header('cache-control', 'no-store')
  get(@Param('id') id: string): Promise<AdminBooking> {
    return this.bookings.get(id);
  }

  @Patch(':id/status')
  changeStatus(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(changeBookingStatusSchema)) body: ChangeBookingStatus,
    @CurrentAdmin() admin: AuthUser,
  ): Promise<AdminBooking> {
    return this.bookings.changeStatus(id, body, admin);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAdminBookingSchema)) body: UpdateAdminBooking,
  ): Promise<AdminBooking> {
    return this.bookings.update(id, body);
  }
}
