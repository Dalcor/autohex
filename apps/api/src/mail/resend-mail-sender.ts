import { MailSender, type MailMessage } from './mail-sender';

/** API Resend: https://resend.com/docs/api-reference/emails/send-email */
export const RESEND_ENDPOINT = 'https://api.resend.com/emails';
/** Скільки чекаємо відповіді Resend, перш ніж вважати спробу невдалою. */
const TIMEOUT_MS = 10_000;

/** Справжня пошта через Resend (`MAIL_PROVIDER=real`, D-607). Не 2xx — помилка з кодом і початком відповіді. */
export class ResendMailSender extends MailSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    super();
  }

  async send(message: MailMessage): Promise<void> {
    const res = await this.fetchFn(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        ...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const details = (await res.text().catch(() => '')).slice(0, 300);
      throw new Error(`Resend відповів ${res.status}: ${details}`);
    }
  }
}
