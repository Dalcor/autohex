import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule, type AppOptions } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Застосунок для тестів через supertest: той самий AppModule і configureApp, що в main.ts.
 * `controllers` — тестові контролери (напр. ехо-ендпоінт для перевірки валідації).
 * PrismaService можна підмінити (напр. `FakePrisma` з test/fake-prisma.ts), щоб тест не залежав від БД.
 */
export async function makeApp(
  options: AppOptions & {
    controllers?: Type[];
    prisma?: object;
    /** Підміна будь-якого провайдера за токеном (напр. паузи повторів пошти M6). */
    overrides?: { token: unknown; value: unknown }[];
  } = {
    testSupport: false,
  },
): Promise<INestApplication> {
  let builder = Test.createTestingModule({
    imports: [AppModule.forRoot({ testSupport: options.testSupport })],
    controllers: options.controllers ?? [],
  });
  if (options.prisma) builder = builder.overrideProvider(PrismaService).useValue(options.prisma);
  for (const o of options.overrides ?? [])
    builder = builder.overrideProvider(o.token).useValue(o.value);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ bodyParser: false, logger: false });
  configureApp(app, { testSupport: options.testSupport });
  await app.init();
  return app;
}
