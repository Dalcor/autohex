import { TEST_NOW_HEADER, type TestBookingRow } from '@autohex/contracts';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { TestInfo } from '@playwright/test';
import { API_URL, TEST_NOW } from '../fixtures';
import { saveScreenshot } from './screens';

/** Пробіли formatUAH (нерозривний, вузький) → звичайні, щоб порівнювати з текстом AC. */
export const plain = (s: string) => s.replace(/[  ]/g, ' ');

/** Головна кнопка кроку в нижній панелі майстра. */
export const primary = (page: Page, name: string | RegExp = 'Далі') =>
  page.getByTestId('wizard-bar').getByRole('button', { name });

/** AC-M3-17: головна кнопка видна без прокрутки (у межах вікна) і має висоту ≥ 48 px. */
export async function expectPrimaryOnScreen(page: Page, name: string | RegExp = 'Далі') {
  const button = primary(page, name);
  await expect(button).toBeInViewport({ ratio: 1 });
  const box = await button.boundingBox();
  const viewport = page.viewportSize();
  expect(box && viewport && box.y + box.height <= viewport.height).toBeTruthy();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);
}

/**
 * Кроки-форми («Авто і контакти», «Перевірка», D-740): кнопка — звичайний блок у кінці форми, не липка;
 * після прокрутки до неї вона повністю у вікні й має висоту ≥ 48 px.
 */
export async function expectPrimaryAtFormEnd(page: Page, name: string | RegExp = 'Далі') {
  const bar = page.getByTestId('wizard-bar');
  await expect(bar).toHaveAttribute('data-sticky', 'false');
  expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe('static');
  const button = primary(page, name);
  await button.scrollIntoViewIfNeeded();
  await expect(button).toBeInViewport({ ratio: 1 });
  expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(48);
}

/**
 * Поле з фокусом після помилки видно повністю: верх його підпису не під липкою шапкою сайту
 * (`toBeInViewport` пропустив би поле, сховане під шапкою).
 */
export async function expectFieldBelowHeader(page: Page, id: string) {
  await expect(page.locator(`#${id}`)).toBeFocused();
  await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 1 });
  const header = await page.getByRole('banner').boundingBox();
  const label = await page.locator(`label[for="${id}"]`).boundingBox();
  expect(header && label && label.y >= header.y + header.height).toBeTruthy();
}

export async function expectStep(page: Page, step: string, title: string) {
  await expect(page).toHaveURL(new RegExp(`/booking\\?step=${step}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
}

export async function chooseBranch(page: Page, name: string) {
  await page.getByRole('radio', { name: new RegExp(name) }).check();
}

/** Чекбокс послуги прихований (sr-only), клікабельний увесь рядок — клікаємо рядок, як клієнт. */
export async function checkService(page: Page, name: string | RegExp) {
  const box = page.getByRole('checkbox', { name });
  if (await box.isChecked()) return;
  await page.locator('label', { has: box }).click();
  await expect(box).toBeChecked();
}

/** День у стрічці і час у сітці (час — «10:00»). */
export async function chooseSlot(page: Page, date: string, time: string) {
  await page.getByTestId(`day-${date}`).click();
  await page
    .getByTestId('slot')
    .filter({ hasText: new RegExp(`^${time}$`) })
    .click();
}

export type Details = {
  name: string;
  phone: string;
  make: string;
  model: string;
  year?: string;
  email?: string;
};

export async function fillDetails(page: Page, d: Details) {
  await page.getByLabel('Ім’я').fill(d.name);
  const phone = page.getByLabel('Телефон');
  await phone.fill(d.phone);
  await phone.blur();
  await page.getByRole('combobox', { name: 'Марка' }).click();
  await page.getByRole('option', { name: d.make, exact: true }).click();
  await page.getByLabel('Модель').fill(d.model);
  if (d.year) await page.getByLabel(/Рік випуску/).fill(d.year);
  if (d.email) await page.getByLabel('Email').fill(d.email);
  await page.getByRole('checkbox', { name: /Погоджуюся на обробку/ }).check();
}

export const OLENA: Details = {
  name: 'Олена',
  phone: '067 123 45 67',
  make: 'Toyota',
  model: 'Corolla',
  year: '2016',
};

/** Проходить майстер від філії до «Перевірки» (крок за кроком, як клієнт). */
export async function walkToReview(
  page: Page,
  opts: {
    branch?: string;
    services?: (string | RegExp)[];
    date?: string;
    time?: string;
    /** Email клієнта (M6: копія листа клієнту). */
    email?: string;
  } = {},
) {
  await page.goto('/booking');
  await expectStep(page, 'branch', 'Філія');
  await chooseBranch(page, opts.branch ?? 'AutoHex Оболонь');
  await primary(page).click();
  await expectStep(page, 'services', 'Послуги');
  for (const s of opts.services ?? [/Заміна передніх гальмівних колодок/])
    await checkService(page, s);
  await primary(page).click();
  await expectStep(page, 'time', 'Дата і час');
  await chooseSlot(page, opts.date ?? '2027-01-14', opts.time ?? '10:00');
  await primary(page).click();
  await expectStep(page, 'details', 'Авто і контакти');
  await fillDetails(page, { ...OLENA, email: opts.email });
  await primary(page).click();
  await expectStep(page, 'review', 'Перевірка');
}

/** Заявки в тестовій БД (GET /__test__/bookings). */
export async function dbBookings(request: APIRequestContext): Promise<TestBookingRow[]> {
  const res = await request.get(`${API_URL}/__test__/bookings`);
  expect(res.ok()).toBeTruthy();
  return ((await res.json()) as { items: TestBookingRow[] }).items;
}

/** Заповнити слоти напряму в БД (POST /__test__/bookings), минаючи ліміти. */
export async function fillSlots(
  request: APIRequestContext,
  branchSlug: string,
  startsAt: string[],
  count = 1,
) {
  const res = await request.post(`${API_URL}/__test__/bookings`, {
    data: { branchSlug, startsAt, count },
  });
  expect(res.status()).toBe(201);
}

/** Усі початки слотів дня з графіком hh:mm…hh:mm (для «день повний»). */
export function daySlots(date: string, from: string, to: string): string[] {
  const out: string[] = [];
  const [fh, fm] = from.split(':').map(Number);
  const [th, tm] = to.split(':').map(Number);
  for (let m = (fh ?? 0) * 60 + (fm ?? 0); m + 30 <= (th ?? 0) * 60 + (tm ?? 0); m += 30) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    out.push(`${date}T${hh}:${mm}:00+02:00`);
  }
  return out;
}

/** Запис напряму через API (інший клієнт), з тим самим «зараз». */
export async function bookViaApi(
  request: APIRequestContext,
  body: { startsAt: string; phone: string; branchSlug?: string },
) {
  return request.post(`${API_URL}/bookings`, {
    headers: { [TEST_NOW_HEADER]: TEST_NOW },
    data: {
      branchSlug: body.branchSlug ?? 'obolon',
      serviceSlugs: ['oil-change'],
      startsAt: body.startsAt,
      customer: { name: 'Іван', phone: body.phone },
      car: { make: 'Skoda', model: 'Octavia' },
      consent: true,
    },
  });
}

/**
 * Скріншот кроку майстра в docs/screenshots/M3 — вікно (360×740 / 1440×900), як його бачить клієнт:
 * на знімку всієї сторінки липкі шапка і панель кроку «висіли» б посередині кадру.
 */
export async function bookingShot(page: Page, testInfo: TestInfo, name: string) {
  await saveScreenshot(page, testInfo, 'M3', name, { fullPage: false });
}

/** Стан майстра з sessionStorage (zustand persist) — що вже обрано після переходу за посиланням. */
export async function draftOf(page: Page): Promise<{
  branchSlug: string | null;
  serviceSlugs: string[];
  startsAt: string | null;
  details: { comment?: string };
} | null> {
  const raw = await page.evaluate(() => sessionStorage.getItem('autohex-booking'));
  return raw ? (JSON.parse(raw) as { state: never }).state : null;
}

/** Після переходу за посиланням: майстер на кроці `step` з обраними послугами. */
export async function expectWizardWith(page: Page, step: string, services: string[]) {
  await expect(page).toHaveURL(new RegExp(`/booking\\?step=${step}$`));
  await expect.poll(async () => (await draftOf(page))?.serviceSlugs).toEqual(services);
}
