import { apiErrorSchema, apiMessages } from '@autohex/contracts';
import { Body, Controller, Get, type INestApplication, Post } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { makeApp } from '../../test/make-app';
import { ApiException } from './api-exception';
import { ZodValidationPipe } from './zod-validation.pipe';

const echoSchema = z.object({
  name: z.string().min(1, 'Вкажіть ім’я'),
  car: z.object({ year: z.number().int().min(1950, 'Рік — від 1950') }),
});

@Controller('echo')
class EchoController {
  @Post()
  create(@Body(new ZodValidationPipe(echoSchema)) body: z.infer<typeof echoSchema>) {
    return body;
  }

  @Get('boom')
  boom(): never {
    throw new Error('ECONNREFUSED 127.0.0.1:5432 at Socket.connect');
  }

  @Get('taken')
  taken(): never {
    throw ApiException.conflict('Цей час щойно зайняли. Оберіть інший.');
  }
}

describe('Формат помилок API', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await makeApp({ testSupport: false, controllers: [EchoController] });
  });
  afterAll(() => app.close());

  it('AC-M0-05 невалідне тіло → 400 VALIDATION_ERROR з fields для кожного поля', async () => {
    const res = await request(app.getHttpServer())
      .post('/echo')
      .send({ name: '', car: { year: 1900 } });
    expect(res.status).toBe(400);
    expect(apiErrorSchema.parse(res.body)).toEqual({
      code: 'VALIDATION_ERROR',
      message: apiMessages.validation,
      fields: { name: 'Вкажіть ім’я', 'car.year': 'Рік — від 1950' },
    });
  });

  it('AC-M0-05 тіло не того типу і зламаний JSON → 400 VALIDATION_ERROR з fields', async () => {
    const notObject = await request(app.getHttpServer()).post('/echo').send([1, 2]);
    expect(notObject.status).toBe(400);
    expect(notObject.body.code).toBe('VALIDATION_ERROR');
    expect(notObject.body.fields).toHaveProperty('_form');

    const broken = await request(app.getHttpServer())
      .post('/echo')
      .set('content-type', 'application/json')
      .send('{"name": ');
    expect(broken.status).toBe(400);
    expect(broken.body).toEqual({
      code: 'VALIDATION_ERROR',
      message: apiMessages.badJson,
      fields: {},
    });
  });

  it('AC-M0-05 завелике тіло → VALIDATION_ERROR з текстом про обсяг, а не «не вдалося прочитати»', async () => {
    const res = await request(app.getHttpServer())
      .post('/echo')
      .send({ name: 'x'.repeat(200_000), car: { year: 2016 } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      code: 'VALIDATION_ERROR',
      message: apiMessages.tooLarge,
      fields: {},
    });
  });

  it('AC-M0-05 валідне тіло проходить і повертається вже розібраним', async () => {
    const res = await request(app.getHttpServer())
      .post('/echo')
      .send({ name: 'Олена', car: { year: 2016 } });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ name: 'Олена', car: { year: 2016 } });
  });

  it('невідома помилка → 500 INTERNAL з людським текстом, без стеку і технічних деталей', async () => {
    const res = await request(app.getHttpServer()).get('/echo/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ code: 'INTERNAL', message: apiMessages.internal });
    expect(res.text).not.toMatch(/ECONNREFUSED|stack|Error|at /);
  });

  it('ApiException віддається як є: код, статус і текст сервісу', async () => {
    const res = await request(app.getHttpServer()).get('/echo/taken');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'CONFLICT',
      message: 'Цей час щойно зайняли. Оберіть інший.',
    });
  });

  it('неіснуючий маршрут → 404 NOT_FOUND українською, без «Cannot GET»', async () => {
    const res = await request(app.getHttpServer()).get('/nema-takoho');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ code: 'NOT_FOUND', message: apiMessages.notFound });
  });
});
