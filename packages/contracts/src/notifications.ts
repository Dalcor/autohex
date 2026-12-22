import { z } from 'zod';

/** Шаблони листів M6 (docs/spec.md, M6): назва йде в `NotificationLog.template`. */
export const NOTIFICATION_TEMPLATES = {
  bookingCreatedAdmin: 'booking-created-admin',
  bookingCreatedCustomer: 'booking-created-customer',
} as const;
export type NotificationTemplate =
  (typeof NOTIFICATION_TEMPLATES)[keyof typeof NOTIFICATION_TEMPLATES];

export const notificationStatusSchema = z.enum(['SENT', 'FAILED']);
export type NotificationStatus = z.infer<typeof notificationStatusSchema>;

/** Рядок `GET /__test__/notifications` (лише NODE_ENV=test): журнал листів, від найстаршого. */
export const testNotificationSchema = z.object({
  channel: z.enum(['EMAIL', 'SMS']),
  to: z.string(),
  template: z.string(),
  /** «AH-1» або null, якщо заявку вже видалено. */
  bookingNumber: z.string().nullable(),
  status: notificationStatusSchema,
});
export type TestNotification = z.infer<typeof testNotificationSchema>;
export const testNotificationListSchema = z.object({ items: z.array(testNotificationSchema) });
export type TestNotificationList = z.infer<typeof testNotificationListSchema>;

/**
 * `POST /__test__/mail/fail` (лише NODE_ENV=test): наступні `count` надсилань mock-пошти кидають помилку —
 * так e2e перевіряє, що збій пошти не ламає запис (AC-M6-03). 0 — вимкнути збій.
 */
export const testMailFailSchema = z.object({ count: z.number().int().min(0).max(1000) });
export type TestMailFail = z.infer<typeof testMailFailSchema>;
