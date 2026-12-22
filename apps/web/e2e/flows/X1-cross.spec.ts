import AxeBuilder from '@axe-core/playwright';
import {
  bookingStatusLabels,
  finalStatusMessage,
  forbiddenTransitionMessage,
  statusChangedToast,
  TEST_NOW_HEADER,
  type AdminBookingList,
  type BookingStatus,
  type TestMail,
  type TestNotification,
} from '@autohex/contracts';
import type { Browser, BrowserContext, Page, TestInfo } from '@playwright/test';
import { ADMIN, API_URL, expect, loginAsAdmin, TEST_NOW, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { bookingRows, statusTab } from '../helpers/admin';
import {
  checkService,
  chooseBranch,
  chooseSlot,
  dbBookings,
  expectStep,
  fillDetails,
  plain,
  primary,
  type Details,
} from '../helpers/booking';
import { TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/**
 * X1 — наскрізний ланцюг v1 на одній базі, без моків API (лише /__test__/* для читання пошти й БД):
 *
 *  M0 → M3   клієнт з головної («Записатися» в шапці) проходить майстер (F-02) — заявка A, Олена, 2 послуги, чт 10:00;
 *  M3 → M6   лист філії (і копія клієнту) у mock-скриньці: адресат, тема з «AH-…», вміст;
 *  M4        адміністратор в іншому контексті: редірект на вхід, вхід через форму (F-02 крок 12, AC-M4-03);
 *  M3 → M5   список відкритий ДО запису — заявки з’являються без перезавантаження (F-13, AC-M5-02);
 *  M2 → M3   друга заявка B з посилання філії `/booking?branch=obolon` (F-03 крок 2) на той самий чт 10:00 →
 *            слот заповнений (slotCapacity=2, AC-M3-04);
 *  M5        A: NEW → CONFIRMED → IN_PROGRESS (на кожному кроці — підпис, колір бейджа, лише дозволені кнопки,
 *            заборонені переходи через API → 409); слот усе ще зайнятий;
 *  M5 → M3   B → CANCELLED з причиною (F-12, AC-M5-07) → 10:00 знову доступний у майстрі іншого клієнта;
 *  M5        A → DONE (AC-M5-06): кнопок немає, PATCH → 409.
 *  M5 → M3   окремий тест: скасування з CONFIRMED і з IN_PROGRESS теж звільняє чт 10:00 (AC-M5-07, AC-M3-04).
 *
 * Номер, дата/час, послуги й сума звіряються між сторінкою успіху, листом і адмінкою.
 */

const THU = '2027-01-14';
const THU_10_LIST = 'чт 14.01 10:00';
const THU_10_LONG = 'чт, 14 січня, 10:00';

const OLENA: Details = {
  name: 'Олена',
  phone: '067 123 45 67',
  make: 'Toyota',
  model: 'Corolla',
  year: '2016',
  email: 'olena@gmail.com',
};
const IVAN: Details = {
  name: 'Іван',
  phone: '063 222 33 44',
  make: 'Skoda',
  model: 'Octavia',
};

/** Що клієнт бачить про запис — і що мусить збігтися в листі та адмінці. */
type Seen = {
  number: string;
  when: string;
  services: { name: string; price: string }[];
  total: string;
};

const BADGE_TONE: Record<BookingStatus, string> = {
  NEW: 'bg-accent',
  CONFIRMED: 'bg-ink',
  IN_PROGRESS: 'bg-info',
  DONE: 'bg-success',
  CANCELLED: 'bg-surface',
};

/** Кнопки переходу для кожного статусу (docs/spec.md, M5 «Статуси і переходи»). */
const ACTIONS: Record<BookingStatus, string[]> = {
  NEW: ['Підтвердити', 'Скасувати'],
  CONFIRMED: ['Взяти в роботу', 'Скасувати'],
  IN_PROGRESS: ['Завершити', 'Скасувати'],
  DONE: [],
  CANCELLED: [],
};
const ALL_ACTIONS = ['Підтвердити', 'Взяти в роботу', 'Завершити', 'Скасувати'];

/** Послуги в тексті йдуть у тому самому порядку, що й на сторінці успіху. */
function expectSameOrder(text: string, seen: Seen, where: string) {
  const at = seen.services.map((s) => text.indexOf(s.name));
  expect(
    at.every((i) => i >= 0),
    `${where}: усі послуги`,
  ).toBe(true);
  expect(at, `${where}: порядок послуг як на сторінці успіху`).toEqual(
    [...at].sort((x, y) => x - y),
  );
}

async function seriousAxe(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Загальні перевірки екрана: без горизонтальної прокрутки, зони ≥ 48, axe, без технічних слів. */
async function checkScreen(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready);
  await expectNoHorizontalScroll(page);
  expect.soft(await findSmallTapTargets(page), `${label}: зони < 48×48`).toEqual([]);
  expect.soft(await seriousAxe(page), `${label}: axe serious/critical`).toEqual([]);
  expect(await visibleText(page.locator('body')), `${label}: технічні слова`).not.toMatch(
    TECH_WORDS,
  );
}

async function shot(page: Page, testInfo: TestInfo, name: string, fullPage = true) {
  await page.evaluate(() => document.fonts.ready);
  await saveScreenshot(page, testInfo, 'X1', name, { fullPage });
}

async function readMailbox(page: Page): Promise<TestMail[]> {
  const res = await page.request.get(`${API_URL}/__test__/mail`);
  expect(res.ok()).toBeTruthy();
  return ((await res.json()) as { items: TestMail[] }).items;
}

async function notificationLog(page: Page): Promise<string[]> {
  const res = await page.request.get(`${API_URL}/__test__/notifications`);
  expect(res.ok()).toBeTruthy();
  const { items } = (await res.json()) as { items: TestNotification[] };
  return items.map((n) => `${n.bookingNumber} ${n.template} ${n.to} ${n.status}`).sort();
}

/** Кроки «Дата і час» → «Перевірка» → «Підтвердити запис» → сторінка успіху. Повертає побачене клієнтом. */
async function finishWizard(page: Page, details: Details, testInfo: TestInfo, tag: string) {
  await expectStep(page, 'time', 'Дата і час');
  await chooseSlot(page, THU, '10:00');
  await expect(page.getByTestId('time-summary')).toHaveText(`AutoHex Оболонь, ${THU_10_LONG}`);
  await primary(page).click();
  await expectStep(page, 'details', 'Авто і контакти');
  await fillDetails(page, details);
  await primary(page).click();
  await expectStep(page, 'review', 'Перевірка');
  const review = page.getByTestId('booking-review');
  await expect(review).toContainText('AutoHex Оболонь');
  await expect(review).toContainText(THU_10_LONG);
  await expect(review).toContainText(details.name);
  await shot(page, testInfo, `${tag}-review`, false);
  const reviewText = plain(await review.innerText());

  await primary(page, 'Підтвердити запис').click();
  await expect(page).toHaveURL(/\/booking\/success\?token=[\w-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
  const main = page.getByRole('main');
  const number = (await page.getByTestId('booking-number').innerText()).trim();
  const when = (await page.getByTestId('booking-when').innerText()).trim();
  const servicesDd = main
    .locator('dt', { hasText: 'Послуги' })
    .locator('xpath=following-sibling::dd');
  const services = await servicesDd.locator('li').evaluateAll((lis) =>
    lis.map((li) => {
      const [name, price] = Array.from(li.querySelectorAll('span')).map((s) => s.textContent ?? '');
      return { name: name ?? '', price: price ?? '' };
    }),
  );
  const totalLine = plain(await servicesDd.locator('p').last().innerText());
  const total = totalLine.split('\n').pop()?.trim() ?? '';
  const seen: Seen = {
    number,
    when,
    services: services.map((s) => ({ name: plain(s.name), price: plain(s.price) })),
    total: plain(total),
  };
  // Перевірка перед відправкою показувала ті самі послуги і суму.
  for (const s of seen.services) {
    expect(reviewText).toContain(s.name);
    expect(reviewText).toContain(s.price);
  }
  expect(reviewText).toContain(seen.total);
  return seen;
}

/** Крок «Дата і час» в окремому контексті клієнта: чи є 10:00 у четвер в Оболоні. */
async function thursday10(probe: Page) {
  await probe.goto('/booking?branch=obolon&service=oil-change');
  await expectStep(probe, 'time', 'Дата і час');
  await probe.getByTestId(`day-${THU}`).click();
  await expect(probe.getByTestId('slot').first()).toBeVisible();
  return probe.getByTestId('slot').filter({ hasText: /^10:00$/ });
}

async function newClientContext(browser: Browser): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(TEST_NOW));
  await page.setExtraHTTPHeaders({ [TEST_NOW_HEADER]: TEST_NOW });
  return { ctx, page };
}

/** Картка заявки: бейдж, кнопки — лише дозволені переходи, кінцевий текст для DONE/CANCELLED. */
async function expectStatusCard(admin: Page, status: BookingStatus) {
  const card = admin.locator('section[aria-labelledby="status-title"]');
  const badge = card.locator('span.rounded-full');
  await expect(badge).toHaveText(bookingStatusLabels[status]);
  await expect(badge).toHaveClass(new RegExp(BADGE_TONE[status]));
  for (const name of ALL_ACTIONS) {
    await expect(
      card.getByRole('button', { name, exact: true }),
      `«${name}» для статусу ${status}`,
    ).toHaveCount(ACTIONS[status].includes(name) ? 1 : 0);
  }
  if (status === 'DONE')
    await expect(card).toContainText('Заявка виконана. Статус більше не змінюється.');
  if (status === 'CANCELLED')
    await expect(card).toContainText('Заявку скасовано. Статус більше не змінюється.');
}

/** Заборонений перехід через API (сесія адміністратора) → 409 з людським текстом. */
async function expectForbidden(admin: Page, id: string, from: BookingStatus, to: BookingStatus) {
  const res = await admin.request.patch(`/api/admin/bookings/${id}/status`, {
    data: { status: to },
    headers: { [TEST_NOW_HEADER]: TEST_NOW },
  });
  expect(res.status(), `${from} → ${to}`).toBe(409);
  const body = (await res.json()) as { code: string; message: string };
  expect(body.code).toBe('CONFLICT');
  expect(body.message).toBe(
    from === 'DONE' || from === 'CANCELLED'
      ? finalStatusMessage(from)
      : forbiddenTransitionMessage(from, to),
  );
}

async function changeStatus(admin: Page, action: string, to: BookingStatus) {
  await admin.getByRole('button', { name: action, exact: true }).click();
  await expect(admin.getByRole('status').filter({ hasText: statusChangedToast(to) })).toBeVisible();
  await expectStatusCard(admin, to);
}

/** Наявна в БД заявка (через /__test__/bookings) на чт 10:00 в Оболоні з потрібним статусом. */
async function seedThursday10(page: Page, status: BookingStatus) {
  const res = await page.request.post(`${API_URL}/__test__/bookings`, {
    data: { branchSlug: 'obolon', startsAt: [`${THU}T10:00:00+02:00`], count: 1, status },
  });
  expect(res.status()).toBe(201);
}

/** Скасування з картки через діалог з причиною (F-12): тост, бейдж «Скасована», причина в історії. */
async function cancelWithReason(admin: Page, number: string, reason: string) {
  await admin.getByRole('button', { name: 'Скасувати', exact: true }).click();
  const dialog = admin.getByRole('alertdialog');
  await expect(dialog).toContainText(`Скасувати заявку ${number}?`);
  await dialog.getByLabel(/Причина/).fill(reason);
  await dialog.getByRole('button', { name: 'Скасувати заявку' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    admin.getByRole('status').filter({ hasText: statusChangedToast('CANCELLED') }),
  ).toBeVisible();
  await expectStatusCard(admin, 'CANCELLED');
  const history = admin.getByTestId('booking-history').getByRole('listitem');
  await expect(history.last()).toContainText('Скасована');
  await expect(history.last()).toContainText(`Причина: ${reason}`);
}

async function adminApiList(admin: Page, query: string): Promise<AdminBookingList> {
  const res = await admin.request.get(`/api/admin/bookings${query}`, {
    headers: { [TEST_NOW_HEADER]: TEST_NOW },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as AdminBookingList;
}

test.describe('X1 наскрізний ланцюг v1', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('X1 F-02 F-13 F-03 F-11 F-12 AC-M3-04 AC-M5-02 AC-M5-05 AC-M5-06 AC-M5-07 AC-M6-01 AC-M6-02 клієнт записується → лист філії → адмін бачить без перезавантаження → NEW…DONE і CANCELLED звільняє слот', async ({
    page,
    browser,
    request,
  }, testInfo) => {
    test.setTimeout(240_000);
    const isDesktop = testInfo.project.name === 'desktop';

    // ── M4: адміністратор у власному контексті відкриває список ДО запису (F-13 крок 1) ──────────────
    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    // Годинник під керуванням тесту: інтервал автооновлення (30 с) прокручуємо, а не чекаємо.
    await admin.clock.install({ time: new Date(TEST_NOW) });
    await admin.setExtraHTTPHeaders({ [TEST_NOW_HEADER]: TEST_NOW });
    await admin.goto('/admin/bookings');
    await expect(admin).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings$/);
    await expect(admin.locator('form[data-ready]')).toBeVisible();
    await admin.getByRole('textbox', { name: 'Email' }).fill(ADMIN.email);
    await admin.getByRole('textbox', { name: 'Пароль' }).fill(ADMIN.password);
    await admin.getByRole('button', { name: 'Увійти' }).click();
    await expect(admin).toHaveURL(/\/admin\/bookings$/);
    await expect(statusTab(admin, 'Нові')).toHaveAccessibleName('Нові 0');
    await expect(admin.getByText(/^Заявок ще немає\./)).toBeVisible();
    await expect(admin).toHaveTitle('Заявки · AutoHex Адмінка');
    await shot(admin, testInfo, 'X1-01-admin-empty');

    // ── M0 → M3: заявка A з головної (F-02) ─────────────────────────────────────────────────────────
    await page.goto('/');
    await page.getByRole('banner').getByRole('link', { name: 'Записатися' }).click();
    await expectStep(page, 'branch', 'Філія');
    await chooseBranch(page, 'AutoHex Оболонь');
    await primary(page).click();
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /Заміна передніх гальмівних колодок/);
    await checkService(page, /Заміна моторної оливи/);
    await expect
      .poll(async () => plain(await page.getByTestId('services-summary').innerText()))
      .toBe('Обрано 2: від 1 150 ₴, близько 1 год 15 хв');
    await primary(page).click();
    const a = await finishWizard(page, OLENA, testInfo, 'X1-02-client-A');
    expect(a).toEqual({
      number: 'AH-1',
      when: THU_10_LONG,
      // Порядок — як у каталозі (не порядок кліків); головне — однаковий скрізь (звіряємо нижче).
      services: expect.arrayContaining([
        { name: 'Заміна передніх гальмівних колодок', price: '700 ₴' },
        { name: 'Заміна моторної оливи і масляного фільтра', price: 'від 450 ₴' },
      ]),
      total: 'від 1 150 ₴',
    });
    expect(a.services).toHaveLength(2);
    await checkScreen(page, 'успіх A');
    await shot(page, testInfo, 'X1-03-client-A-success');

    // ── M6: листи в mock-скриньці ──────────────────────────────────────────────────────────────────
    await expect.poll(async () => (await readMailbox(page)).length).toBe(2);
    const mailA = (await readMailbox(page)).find((m) => m.to === 'obolon@autohex.local');
    const copyA = (await readMailbox(page)).find((m) => m.to === OLENA.email);
    expect(mailA, 'лист філії Оболонь').toBeTruthy();
    expect(copyA, 'копія клієнту').toBeTruthy();
    expect(mailA?.subject).toBe(`Нова заявка ${a.number} · Оболонь · ${THU_10_LIST}`);
    const textA = plain(mailA?.text ?? '');
    expect(textA).toContain(`Нова заявка ${a.number} на ${a.when}, AutoHex Оболонь.`);
    expect(textA).toContain('Клієнт: Олена');
    expect(textA).toContain('Телефон: +380 67 123 45 67');
    expect(textA).toContain('Авто: Toyota Corolla, 2016');
    expect(textA).toContain(`Email: ${OLENA.email}`);
    for (const s of a.services) expect(textA).toContain(`- ${s.name} — ${s.price}`);
    expectSameOrder(textA, a, 'лист філії');
    expect(textA).toContain(`Разом: ${a.total}, близько 1 год 15 хв`);
    const adminUrl = /Відкрити заявку: (\S+)/.exec(textA)?.[1] ?? '';
    expect(adminUrl).toMatch(/\/admin\/bookings\/\w+$/);
    expect(copyA?.subject).toBe(`Ви записані в AutoHex на ${a.when}`);
    const copyText = plain(copyA?.text ?? '');
    expect(copyText).toContain(`Номер запису ${a.number}.`);
    for (const s of a.services) expect(copyText).toContain(`- ${s.name} — ${s.price}`);
    expect(copyText).toContain(`Разом: ${a.total}`);
    await expect
      .poll(() => notificationLog(page))
      .toEqual([
        `AH-1 booking-created-admin obolon@autohex.local SENT`,
        `AH-1 booking-created-customer ${OLENA.email} SENT`,
      ]);

    // ── F-13: заявка з’являється в адмінці без перезавантаження ─────────────────────────────────────
    await expect(bookingRows(admin)).toHaveCount(0);
    await admin.clock.fastForward(30_000);
    await expect(bookingRows(admin)).toHaveCount(1);
    await expect(statusTab(admin, 'Нові')).toHaveAccessibleName('Нові 1');
    await expect(admin).toHaveTitle('(1) AutoHex Адмінка');
    const rowA = bookingRows(admin).first();
    for (const s of ['Нова', a.number, THU_10_LIST, 'Оболонь', 'Олена', '+380 67 123 45 67'])
      await expect(rowA).toContainText(s);
    // Сума в рядку — лише в десктопній таблиці; мобільний рядок її не показує (spec M5 цього не вимагає).
    if (isDesktop) expect(plain(await rowA.innerText())).toContain(a.total);
    await shot(admin, testInfo, 'X1-04-admin-list-A');

    // ── M2 → M3: заявка B за посиланням філії (F-03 крок 2), той самий чт 10:00 ─────────────────────
    await page.goto('/booking?branch=obolon');
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /Заміна моторної оливи/);
    await primary(page).click();
    const b = await finishWizard(page, IVAN, testInfo, 'X1-05-client-B');
    expect(b).toEqual({
      number: 'AH-2',
      when: THU_10_LONG,
      services: [{ name: 'Заміна моторної оливи і масляного фільтра', price: 'від 450 ₴' }],
      total: 'від 450 ₴',
    });
    // Без email — лише лист філії (AC-M6-02).
    await expect.poll(async () => (await readMailbox(page)).length).toBe(3);
    const mailB = (await readMailbox(page)).find((m) => m.subject.includes(b.number));
    expect(mailB?.to).toBe('obolon@autohex.local');
    expect(mailB?.subject).toBe(`Нова заявка ${b.number} · Оболонь · ${THU_10_LIST}`);
    expect(plain(mailB?.text ?? '')).toContain(`Разом: ${b.total}`);

    // У БД — дві заявки NEW на чт 10:00, суми — як бачив клієнт.
    const rows = await dbBookings(request);
    expect(rows.map((r) => [r.number, r.status, r.startsAt, r.estimatedUah])).toEqual(
      expect.arrayContaining([
        [1, 'NEW', '2027-01-14T10:00:00+02:00', 1150],
        [2, 'NEW', '2027-01-14T10:00:00+02:00', 450],
      ]),
    );

    // AC-M3-04: slotCapacity=2 і дві заявки — 10:00 у четвер недоступний іншому клієнту.
    const other = await newClientContext(browser);
    await expect(await thursday10(other.page)).toHaveCount(0);

    // Адмінка підхоплює B без перезавантаження.
    await admin.clock.fastForward(30_000);
    await expect(bookingRows(admin)).toHaveCount(2);
    await expect(statusTab(admin, 'Нові')).toHaveAccessibleName('Нові 2');
    await expect(admin).toHaveTitle('(2) AutoHex Адмінка');
    await expect(bookingRows(admin).first()).toContainText(b.number);
    await checkScreen(admin, 'список заявок');

    // ── M5: A від «Нова» до «В роботі» ──────────────────────────────────────────────────────────────
    await bookingRows(admin).filter({ hasText: a.number }).getByRole('link').click();
    await expect(admin).toHaveURL(/\/admin\/bookings\/[^/?]+/);
    expect(new URL(admin.url()).pathname, 'посилання з листа веде на ту саму заявку').toBe(
      new URL(adminUrl).pathname,
    );
    const idA = new URL(admin.url()).pathname.split('/').pop() ?? '';
    await expect(admin.getByRole('heading', { level: 1 })).toHaveText(`Заявка ${a.number}`);
    const mainA = admin.getByRole('main');
    await expect(mainA).toContainText(a.when);
    const detailText = plain(await mainA.innerText());
    for (const s of a.services) {
      expect(detailText).toContain(s.name);
      expect(detailText).toContain(s.price);
    }
    expectSameOrder(detailText, a, 'картка в адмінці');
    expect(detailText).toMatch(new RegExp(`Разом, близько 1 год 15 хв\\s+${a.total}`));
    await expect(admin.getByRole('link', { name: 'Зателефонувати' })).toHaveAttribute(
      'href',
      'tel:+380671234567',
    );
    const historyA = admin.getByTestId('booking-history').getByRole('listitem');
    await expect(historyA).toHaveCount(1);
    await expect(historyA.first()).toContainText('Створено клієнтом');
    await expectStatusCard(admin, 'NEW');
    await checkScreen(admin, 'картка заявки «Нова»');
    await shot(admin, testInfo, 'X1-06-admin-A-new');
    await expectForbidden(admin, idA, 'NEW', 'IN_PROGRESS');
    await expectForbidden(admin, idA, 'NEW', 'DONE');

    await changeStatus(admin, 'Підтвердити', 'CONFIRMED');
    await expect(historyA).toHaveCount(2);
    await expect(historyA.nth(1)).toContainText('Підтверджена');
    await expect(historyA.nth(1)).toContainText(ADMIN.name);
    await expectForbidden(admin, idA, 'CONFIRMED', 'DONE');
    await shot(admin, testInfo, 'X1-07-admin-A-confirmed');

    await changeStatus(admin, 'Взяти в роботу', 'IN_PROGRESS');
    await expect(historyA).toHaveCount(3);
    await expectForbidden(admin, idA, 'IN_PROGRESS', 'CONFIRMED');
    await shot(admin, testInfo, 'X1-08-admin-A-in-progress');

    // CONFIRMED / IN_PROGRESS займають слот: 10:00 так само недоступний.
    await expect(await thursday10(other.page)).toHaveCount(0);

    // ── F-12: B → «Скасована» з причиною ────────────────────────────────────────────────────────────
    await admin.getByRole('link', { name: 'Усі заявки' }).click();
    await expect(admin).toHaveURL(/\/admin\/bookings$/);
    await expect(statusTab(admin, 'Нові')).toHaveAccessibleName('Нові 1');
    await expect(statusTab(admin, 'В роботі')).toHaveAccessibleName('В роботі 1');
    await expect(bookingRows(admin)).toHaveCount(1);
    await bookingRows(admin).first().getByRole('link').click();
    await expect(admin.getByRole('heading', { level: 1 })).toHaveText(`Заявка ${b.number}`);
    const idB = new URL(admin.url()).pathname.split('/').pop() ?? '';
    await expectStatusCard(admin, 'NEW');
    await admin.getByRole('button', { name: 'Скасувати', exact: true }).click();
    const dialog = admin.getByRole('alertdialog');
    await expect(dialog).toContainText(`Скасувати заявку ${b.number}?`);
    await dialog.getByLabel(/Причина/).fill('Клієнт передумав');
    await shot(admin, testInfo, 'X1-09-admin-B-cancel-dialog', false);
    await dialog.getByRole('button', { name: 'Скасувати заявку' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      admin.getByRole('status').filter({ hasText: statusChangedToast('CANCELLED') }),
    ).toBeVisible();
    await expectStatusCard(admin, 'CANCELLED');
    const historyB = admin.getByTestId('booking-history').getByRole('listitem');
    await expect(historyB).toHaveCount(2);
    await expect(historyB.last()).toContainText('Скасована');
    await expect(historyB.last()).toContainText('Причина: Клієнт передумав');
    await expectForbidden(admin, idB, 'CANCELLED', 'CONFIRMED');
    await checkScreen(admin, 'картка заявки «Скасована»');
    await shot(admin, testInfo, 'X1-10-admin-B-cancelled');

    // Слот звільнився: інший клієнт знову бачить 10:00 (AC-M5-07).
    await expect(await thursday10(other.page)).toHaveCount(1);
    await shot(other.page, testInfo, 'X1-11-client-slot-free', false);

    // ── A → «Виконана» (AC-M5-06) ───────────────────────────────────────────────────────────────────
    await admin.goto(new URL(adminUrl).pathname);
    await expectStatusCard(admin, 'IN_PROGRESS');
    await changeStatus(admin, 'Завершити', 'DONE');
    await expect(historyA).toHaveCount(4);
    await expect(historyA.last()).toContainText('Виконана');
    await expectForbidden(admin, idA, 'DONE', 'CANCELLED');
    await checkScreen(admin, 'картка заявки «Виконана»');
    await shot(admin, testInfo, 'X1-12-admin-A-done');

    // ── Підсумок у списку «Усі»: лічильники і підписи ────────────────────────────────────────────────
    await admin.goto('/admin/bookings?status=all');
    await expect(bookingRows(admin)).toHaveCount(2);
    await expect(bookingRows(admin).filter({ hasText: a.number })).toContainText('Виконана');
    await expect(bookingRows(admin).filter({ hasText: b.number })).toContainText('Скасована');
    for (const [label, n] of [
      ['Нові', 0],
      ['Підтверджені', 0],
      ['В роботі', 0],
      ['Виконані', 1],
      ['Скасовані', 1],
      ['Усі', 2],
    ] as const)
      await expect(statusTab(admin, label)).toHaveAccessibleName(`${label} ${n}`);
    await expect(admin).toHaveTitle('Заявки · AutoHex Адмінка');
    const list = await adminApiList(admin, '?status=DONE,CANCELLED');
    expect(list.items.map((i) => [i.number, i.status, i.estimatedUah]).sort()).toEqual([
      ['AH-1', 'DONE', 1150],
      ['AH-2', 'CANCELLED', 450],
    ]);
    await checkScreen(admin, 'список «Усі»');
    await shot(admin, testInfo, 'X1-13-admin-list-final');

    // Сторінка успіху клієнта після обробки — ті самі номер, час і сума.
    await page.reload();
    await expect(page.getByTestId('booking-number')).toHaveText(b.number);
    await expect(page.getByTestId('booking-when')).toHaveText(b.when);

    await other.ctx.close();
    await adminCtx.close();
  });

  test('X1 F-12 AC-M5-07 AC-M3-04 скасування з «Підтверджена» і з «В роботі» звільняє слот для іншого клієнта', async ({
    page: admin,
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    await loginAsAdmin(admin);

    // Клієнт C записується через майстер на чт 10:00; друге місце займає заявка «В роботі».
    const client = await newClientContext(browser);
    await client.page.goto('/booking?branch=obolon&service=oil-change');
    const c = await finishWizard(client.page, IVAN, testInfo, 'X1-14-client-C');
    await seedThursday10(admin, 'IN_PROGRESS');
    const other = await newClientContext(browser);
    await expect(await thursday10(other.page)).toHaveCount(0);

    // C: «Нова» → «Підтверджена» → слот усе ще зайнятий → скасування з причиною → слот вільний.
    const listC = await adminApiList(admin, '?status=NEW');
    const idC = listC.items.find((i) => i.number === c.number)?.id ?? '';
    await admin.goto(`/admin/bookings/${idC}`);
    await expect(admin.getByRole('heading', { level: 1 })).toHaveText(`Заявка ${c.number}`);
    await changeStatus(admin, 'Підтвердити', 'CONFIRMED');
    await expect(await thursday10(other.page)).toHaveCount(0);
    await cancelWithReason(admin, c.number, 'Клієнт переніс візит');
    await expect(await thursday10(other.page)).toHaveCount(1);

    // Місце знову займає нова заявка; скасування заявки «В роботі» теж звільняє слот.
    await seedThursday10(admin, 'NEW');
    await expect(await thursday10(other.page)).toHaveCount(0);
    const [inProgress] = (await adminApiList(admin, '?status=IN_PROGRESS')).items;
    expect(inProgress).toBeDefined();
    await admin.goto(`/admin/bookings/${inProgress?.id ?? ''}`);
    await expectStatusCard(admin, 'IN_PROGRESS');
    await cancelWithReason(admin, inProgress?.number ?? '', 'Запчастин немає');
    await checkScreen(admin, 'картка «Скасована» з «В роботі»');
    await expect(await thursday10(other.page)).toHaveCount(1);

    const counts = (await adminApiList(admin, '')).counts;
    expect(counts).toMatchObject({ NEW: 1, CONFIRMED: 0, IN_PROGRESS: 0, CANCELLED: 2 });

    await client.ctx.close();
    await other.ctx.close();
  });
});
