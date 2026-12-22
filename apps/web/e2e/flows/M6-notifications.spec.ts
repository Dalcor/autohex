import type { TestNotification } from '@autohex/contracts';
import type { Page, TestInfo } from '@playwright/test';
import { API_URL, expect, test } from '../fixtures';
import { expectNoHorizontalScroll } from '../helpers/a11y';
import { plain, primary, walkToReview } from '../helpers/booking';
import { TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

async function notifications(page: Page): Promise<TestNotification[]> {
  const res = await page.request.get(`${API_URL}/__test__/notifications`);
  expect(res.ok()).toBeTruthy();
  return ((await res.json()) as { items: TestNotification[] }).items;
}

/** Показує HTML листа як сторінку (так його бачить поштовий клієнт) і зберігає знімок у docs/screenshots/M6. */
async function mailShot(page: Page, testInfo: TestInfo, html: string, name: string) {
  await page.setContent(html, { waitUntil: 'load' });
  await expectNoHorizontalScroll(page);
  await saveScreenshot(page, testInfo, 'M6', name);
}

/**
 * M6 «Сповіщення» у браузері: клієнт записується через майстер, листи читаються з mock-пошти
 * (GET /__test__/mail) і журналу (GET /__test__/notifications). Лист філії без email клієнта — F-02 крок 9.
 */
test.describe('M6 Сповіщення', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('AC-M6-01 AC-M6-02 клієнт з email: лист філії і копія клієнту, обидва SENT', async ({
    page,
    readMail,
  }, testInfo) => {
    await walkToReview(page, {
      email: 'olena@gmail.com',
      services: [/Заміна передніх гальмівних колодок/, /Заміна моторної оливи/],
    });
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');

    await expect.poll(async () => (await readMail()).length).toBe(2);
    const mails = await readMail();
    const admin = mails.find((m) => m.to === 'obolon@autohex.local');
    const customer = mails.find((m) => m.to === 'olena@gmail.com');
    expect(admin?.subject).toBe('Нова заявка AH-1 · Оболонь · чт 14.01 10:00');
    expect(customer?.subject).toBe('Ви записані в AutoHex на чт, 14 січня, 10:00');
    expect(plain(admin?.text ?? '')).toContain('Разом: від 1 150 ₴, близько 1 год 15 хв');
    expect(admin?.text).toMatch(/\/admin\/bookings\/\w+/);
    expect(customer?.text).toContain(
      'Маршрут: https://www.google.com/maps/dir/?api=1&destination=',
    );
    await expect
      .poll(async () => (await notifications(page)).map((n) => `${n.template} ${n.status}`).sort())
      .toEqual(['booking-created-admin SENT', 'booking-created-customer SENT']);

    // «Переглянути запис» з листа клієнту відкриває його запис.
    const details = /Переглянути запис: (\S+)/.exec(customer?.text ?? '')?.[1];
    expect(details).toMatch(/\/booking\/success\?token=/);
    await page.goto(new URL(details ?? '').pathname + new URL(details ?? '').search);
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');

    // Вигляд листів (HTML-версія) — для design-reviewer.
    await mailShot(page, testInfo, admin?.html ?? '', 'mail-booking-created-admin');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Нова заявка AH-1');
    const open = page.getByRole('link', { name: 'Відкрити заявку' });
    await expect(open).toBeVisible();
    // Кнопка в межах першого екрана (360×740 на мобільному).
    const box = await open.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
      page.viewportSize()?.height ?? 0,
    );
    await mailShot(page, testInfo, customer?.html ?? '', 'mail-booking-created-customer');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    await expect(page.getByRole('link', { name: 'Переглянути запис' })).toBeVisible();
    await expect(page.getByText('Ціна роботи, запчастини окремо.')).toBeVisible();
    // Друга кнопка «Маршрут» — контурна, зона дотику ≥ 44 px.
    const route = page.getByRole('link', { name: 'Маршрут' });
    await expect(route).toBeVisible();
    expect((await route.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(
      (await page.getByRole('link', { name: 'Переглянути запис' }).boundingBox())?.height ?? 0,
    ).toBeGreaterThanOrEqual(44);
  });

  test('AC-M6-03 пошта не працює — клієнт бачить успіх, у NotificationLog — FAILED', async ({
    page,
    readMail,
  }, testInfo) => {
    const fail = await page.request.post(`${API_URL}/__test__/mail/fail`, {
      data: { count: 100 },
    });
    expect(fail.status()).toBe(204);

    await walkToReview(page, { email: 'olena@gmail.com' });
    await primary(page, 'Підтвердити запис').click();
    await expect(page).toHaveURL(/\/booking\/success\?token=[\w-]+$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    expect(await visibleText(page.getByRole('main'))).not.toMatch(TECH_WORDS);
    await expect(page.getByRole('main')).not.toContainText(/лист|пошт/i);
    await saveScreenshot(page, testInfo, 'M6', 'AC-M6-03-success-without-mail');

    await expect
      .poll(async () => (await notifications(page)).map((n) => `${n.template} ${n.status}`).sort())
      .toEqual(['booking-created-admin FAILED', 'booking-created-customer FAILED']);
    expect(await readMail()).toEqual([]);
  });
});
