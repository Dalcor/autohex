import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { AdminAuthMiddleware } from './admin-guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

/** M4: вхід адміністратора, сесії, захист `/admin/*`. */
@Module({
  controllers: [AuthController],
  providers: [AuthService, AdminAuthMiddleware],
  exports: [AuthService],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(AdminAuthMiddleware)
      .forRoutes(
        { path: 'admin', method: RequestMethod.ALL },
        { path: 'admin/*path', method: RequestMethod.ALL },
      );
  }
}
