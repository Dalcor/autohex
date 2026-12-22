import { slotsQuerySchema, type SlotsQuery, type SlotsResponse } from '@autohex/contracts';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SlotsService } from './slots.service';

/** GET /branches/:slug/slots?from=YYYY-MM-DD&days=14 — публічний, без входу. */
@Controller('branches/:slug/slots')
export class SlotsController {
  constructor(private readonly slots: SlotsService) {}

  @Get()
  list(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(slotsQuerySchema)) query: SlotsQuery,
  ): Promise<SlotsResponse> {
    return this.slots.list(slug, query);
  }
}
