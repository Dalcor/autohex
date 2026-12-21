import { describe, expect, it, vi } from 'vitest';
import { RESEND_ENDPOINT, ResendMailSender } from './resend-mail-sender';

const message = {
  to: 'obolon@autohex.ua',
  subject: 'Нова заявка AH-1',
  text: 'т',
  html: '<p>т</p>',
};

describe('ResendMailSender (без справжніх запитів)', () => {
  it('надсилає POST на API Resend з ключем, відправником, HTML і текстом', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
    await new ResendMailSender('re_test', 'AutoHex <no-reply@autohex.ua>', fetchFn).send(message);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe(RESEND_ENDPOINT);
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer re_test');
    expect(JSON.parse(String(init?.body))).toEqual({
      from: 'AutoHex <no-reply@autohex.ua>',
      to: ['obolon@autohex.ua'],
      subject: 'Нова заявка AH-1',
      html: '<p>т</p>',
      text: 'т',
    });
  });

  it('Idempotency-Key з листа йде в заголовок — повтор після таймауту не надішле дубль (D-657)', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
    const sender = new ResendMailSender('re_test', 'a@b.ua', fetchFn);
    await sender.send({ ...message, idempotencyKey: 'booking-created-admin/ck1' });
    await sender.send(message);
    const headers = fetchFn.mock.calls.map(([, init]) => init?.headers as Record<string, string>);
    expect(headers[0]?.['Idempotency-Key']).toBe('booking-created-admin/ck1');
    expect(headers[1]).not.toHaveProperty('Idempotency-Key');
    // Ключ — лише в заголовку, не в тілі запиту до Resend.
    expect(String(fetchFn.mock.calls[0]?.[1]?.body)).not.toContain('idempotency');
  });

  it('не 2xx — помилка з кодом відповіді (лист піде в повтор і в NotificationLog як FAILED)', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('{"message":"domain not verified"}', { status: 403 }));
    await expect(new ResendMailSender('re_test', 'a@b.ua', fetchFn).send(message)).rejects.toThrow(
      'Resend відповів 403: {"message":"domain not verified"}',
    );
  });
});
