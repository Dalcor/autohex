import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap(): Promise<void> {
  const testSupport = process.env.NODE_ENV === 'test';
  const app = await NestFactory.create(AppModule.forRoot({ testSupport }), { bodyParser: false });
  configureApp(app, { testSupport });
  // API_PORT з команди — для паралельних worktree (D-030) і перемагає PORT з apps/api/.env;
  // PORT задає Render (API_PORT там не встановлено).
  const port = Number(process.env.API_PORT ?? process.env.PORT ?? 4000);
  await app.listen(port);
  Logger.log(`API слухає порт ${port}${testSupport ? ' (NODE_ENV=test)' : ''}`, 'Bootstrap');
}

void bootstrap();
