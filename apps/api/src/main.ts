import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import { startupErrorMessage } from './startup-error';

async function bootstrap(): Promise<void> {
  const testSupport = process.env.NODE_ENV === 'test';
  let app;
  try {
    // abortOnError: false — помилка налаштувань (MAIL_PROVIDER=real без ключа, AC-M6-04; production без
    // WEB_ORIGIN, D-658) доходить сюди і зупиняє старт з людським повідомленням, а не process.abort().
    app = await NestFactory.create(AppModule.forRoot({ testSupport }), {
      bodyParser: false,
      abortOnError: false,
    });
    configureApp(app, { testSupport });
  } catch (e) {
    Logger.error(startupErrorMessage(e), 'Bootstrap');
    process.exit(1);
  }
  // API_PORT з команди — для паралельних worktree (D-030) і перемагає PORT з apps/api/.env;
  // PORT задає Render (API_PORT там не встановлено).
  const port = Number(process.env.API_PORT ?? process.env.PORT ?? 4000);
  await app.listen(port);
  Logger.log(`API слухає порт ${port}${testSupport ? ' (NODE_ENV=test)' : ''}`, 'Bootstrap');
}

void bootstrap();
