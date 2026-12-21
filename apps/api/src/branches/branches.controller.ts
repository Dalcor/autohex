import type { Branch } from '@autohex/contracts';
import { Controller, Get, Param } from '@nestjs/common';
import { BranchesService } from './branches.service';

/** GET /branches, GET /branches/:slug — публічні, без входу. */
@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  list(): Promise<Branch[]> {
    return this.branches.list();
  }

  @Get(':slug')
  get(@Param('slug') slug: string): Promise<Branch> {
    return this.branches.getBySlug(slug);
  }
}
