import type { ServicesResponse } from '@autohex/contracts';
import { Controller, Get } from '@nestjs/common';
import { ServicesService } from './services.service';

/** GET /services — каталог послуг з цінами за роботу. Публічний, без авторизації. */
@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  list(): Promise<ServicesResponse> {
    return this.services.catalog();
  }
}
