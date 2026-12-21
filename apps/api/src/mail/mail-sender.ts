/** Лист: HTML і текстова версія (docs/spec.md, M6 «Шаблони»). */
export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

/**
 * Адаптер пошти (docs/spec.md, 0.4): `MockMailSender` — розробка й тести, `ResendMailSender` — production.
 * Вибір — `MAIL_PROVIDER` (mail-config.ts, D-607). `send` кидає помилку, якщо лист не прийнято.
 */
export abstract class MailSender {
  abstract send(message: MailMessage): Promise<void>;
}
