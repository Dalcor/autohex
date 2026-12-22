import AxeBuilder from '@axe-core/playwright';
import type { TestMail, TestNotification } from '@autohex/contracts';
import type { Page, TestInfo } from '@playwright/test';
import { TEST_NOW_HEADER } from '@autohex/contracts';
import { ADMIN, API_URL, expect, test, TEST_NOW } from '../fixtures';
import { findSmallTapTargets } from '../helpers/a11y';
import {
  checkService,
  chooseBranch,
  chooseSlot,
  dbBookings,
  expectStep,
  fillDetails,
  OLENA,
  plain,
  primary,
  walkToReview,
  type Details,
} from '../helpers/booking';
import { TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';
import pg from 'pg';

/**
 * E2E-перевірка M6 «Сповіщення» (e2e-tester, коло 1): те, чого немає в M6-notifications.spec.ts і F-02.spec.ts.
 * - F-02 крок 9 / AC-M6-02: без email — лише лист філії і один рядок журналу;
 * - лист філії: хто, коли, послуги, телефон (tel:), авто, коментар; «Відкрити заявку» з листа → вхід → та сама адреса;
 * - лист клієнту: номер, філія, адреса, час; «Переглянути запис» — клік у HTML листа відкриває запис;
 * - повтори (D-650, D-651): FAILED → SENT після повтору, без дублів у скриньці;
 * - екранування: <script>/HTML у полях клієнта — текстом у листі, без виконання;
 * - HTML листів на 360 і 1440: прокрутка, зони, axe, розмір шрифту;
 * - коло 2: найдовший email (48 символів) і довга адреса філії, tel:-посилання в обох листах.
 */

/** Звичайна адреса на 25 символів — уже ширша за колонку значення в листі філії на 360 px. */
const LONG_EMAIL = 'o.kovalenko1985@gmail.com';

async function notifications(page: Page): Promise<TestNotification[]> {
  const res = await page.request.get(`${API_URL}/__test__/notifications`);
  expect(res.ok()).toBeTruthy();
  return ((await res.json()) as { items: TestNotification[] }).items;
}

const log = async (page: Page) =>
  (await notifications(page)).map((n) => `${n.template} ${n.to} ${n.status}`).sort();

async function seriousAxe(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** HTML листа як сторінка (так його бачить поштовий клієнт у вікні 360 / 1440). */
async function openMail(page: Page, mail: TestMail | undefined) {
  expect(mail, 'лист є в mock-скриньці').toBeTruthy();
  await page.setContent(mail?.html ?? '', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
}

/** Майстер від філії до «Перевірки» з довільними даними клієнта і коментарем. */
async function walkWith(page: Page, details: Details & { plate?: string; comment?: string }) {
  await page.goto('/booking');
  await expectStep(page, 'branch', 'Філія');
  await chooseBranch(page, 'AutoHex Оболонь');
  await primary(page).click();
  await expectStep(page, 'services', 'Послуги');
  await checkService(page, /Заміна передніх гальмівних колодок/);
  await primary(page).click();
  await expectStep(page, 'time', 'Дата і час');
  await chooseSlot(page, '2027-01-14', '10:00');
  await primary(page).click();
  await expectStep(page, 'details', 'Авто і контакти');
  await fillDetails(page, details);
  if (details.plate) await page.getByLabel(/Держномер/).fill(details.plate);
  if (details.comment) await page.getByLabel(/Що відбувається з авто/).fill(details.comment);
  await primary(page).click();
  await expectStep(page, 'review', 'Перевірка');
}

/** Знімок HTML листа + перевірки верстки на поточній ширині. Повертає дрібні інтерактивні зони. */
async function checkMailLayout(page: Page, testInfo: TestInfo, name: string) {
  // Знімок — до перевірок, щоб дефект верстки лишився доказом у docs/screenshots/M6.
  await saveScreenshot(page, testInfo, 'M6', name);
  // Soft: обидва листи перевіряються навіть після дефекту в першому.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(overflow, `${name}: горизонтальна прокрутка, px`).toBeLessThanOrEqual(0);
  expect.soft(await seriousAxe(page), 'axe serious/critical у листі').toEqual([]);
  // Основний текст листа — не дрібніше 16 px (читабельність на телефоні).
  const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontSize);
  expect.soft(bodyFont).toBe('16px');
  const small = await findSmallTapTargets(page);
  testInfo.annotations.push({ type: `${name}: зони < 48`, description: small.join('; ') || '—' });
  return small;
}

test.describe('M6 e2e', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-02 крок 9 AC-M6-01 AC-M6-02 без email — лише лист філії з даними клієнта; «Відкрити заявку» веде на заявку після входу', async ({
    page,
    browser,
    readMail,
  }, testInfo) => {
    await walkWith(page, { ...OLENA, plate: 'АА1234ВВ', comment: 'Скрипить спереду' });
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');

    // Рівно один лист — філії; клієнт без email копії не отримує.
    await expect.poll(async () => (await readMail()).length).toBe(1);
    await expect.poll(() => log(page)).toEqual(['booking-created-admin obolon@autohex.local SENT']);
    const mails = await readMail();
    const admin = mails[0];
    expect(admin?.to).toBe('obolon@autohex.local');
    expect(admin?.subject).toBe('Нова заявка AH-1 · Оболонь · чт 14.01 10:00');

    // Текстова версія: хто, коли, телефон, авто, коментар, послуги, сума.
    const text = plain(admin?.text ?? '');
    expect(text).toContain('Нова заявка AH-1 на чт, 14 січня, 10:00, AutoHex Оболонь.');
    expect(text).toContain('Клієнт: Олена');
    expect(text).toContain('Телефон: +380 67 123 45 67');
    expect(text).toContain('Авто: Toyota Corolla, 2016, АА1234ВВ');
    expect(text).toContain('Коментар: Скрипить спереду');
    expect(text).toContain('Заміна передніх гальмівних колодок');
    expect(text).not.toContain('Email:');
    expect(text).toMatch(/Відкрити заявку: http:\/\/localhost:\d+\/admin\/bookings\/\w+/);

    // HTML-версія у вікні клієнта: ті самі дані, телефон — tel:.
    await openMail(page, admin);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Нова заявка AH-1');
    const body = plain(await visibleText(page.locator('body')));
    for (const s of [
      'чт, 14 січня, 10:00',
      'AutoHex Оболонь',
      'Олена',
      '+380 67 123 45 67',
      'Toyota Corolla, 2016, АА1234ВВ',
      'Скрипить спереду',
      'Заміна передніх гальмівних колодок',
      'Разом',
    ])
      expect(body).toContain(s);
    await expect(page.getByRole('link', { name: '+380 67 123 45 67' })).toHaveAttribute(
      'href',
      'tel:+380671234567',
    );
    const open = page.getByRole('link', { name: 'Відкрити заявку' });
    const href = (await open.getAttribute('href')) ?? '';
    const webOrigin = new URL(testInfo.project.use.baseURL ?? '').origin;
    expect(new URL(href).origin, 'посилання веде на сайт цього середовища').toBe(webOrigin);
    expect(new URL(href).pathname).toMatch(/^\/admin\/bookings\/c[a-z0-9]{20,}$/);

    // Адміністратор натискає кнопку в листі (без сесії) → вхід → повертається саме на цю заявку.
    const ctx = await browser.newContext({ baseURL: webOrigin });
    const admin2 = await ctx.newPage();
    await admin2.goto(href);
    await expect(admin2).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings%2Fc/);
    await admin2.getByRole('textbox', { name: 'Email' }).fill(ADMIN.email);
    await admin2.getByRole('textbox', { name: 'Пароль' }).fill(ADMIN.password);
    await admin2.getByRole('button', { name: 'Увійти' }).click();
    await expect(admin2).toHaveURL(href);
    await ctx.close();
  });

  test('AC-M6-02 клієнт з email: лист містить номер, філію, адресу, час; «Переглянути запис» і «Маршрут» з HTML листа працюють', async ({
    page,
    readMail,
  }) => {
    await walkToReview(page, { email: 'olena@gmail.com' });
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    await expect.poll(async () => (await readMail()).length).toBe(2);
    const customer = (await readMail()).find((m) => m.to === 'olena@gmail.com');
    const admin = (await readMail()).find((m) => m.to === 'obolon@autohex.local');
    // Лист філії показує email клієнта.
    expect(admin?.text).toContain('Email: olena@gmail.com');

    await openMail(page, customer);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    const body = plain(await visibleText(page.locator('body')));
    expect(body).toContain('AutoHex Оболонь, чт, 14 січня, 10:00.');
    expect(body).toMatch(/Номер запису\s+AH-1/);
    expect(body).toMatch(/Адреса\s+.+Київ/);
    expect(body).toContain('Toyota Corolla, 2016');
    expect(body).toContain('Заміна передніх гальмівних колодок');
    // Телефон філії — tel:, маршрут — Google Maps.
    await expect(page.locator('a[href^="tel:+380"]')).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Маршрут' })).toHaveAttribute(
      'href',
      /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=[\d.]+,[\d.]+$/,
    );

    // Клієнт натискає «Переглянути запис» у листі → сторінка запису з тим самим номером.
    await page.getByRole('link', { name: 'Переглянути запис' }).click();
    await expect(page).toHaveURL(/\/booking\/success\?token=[\w-]+$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    await expect(page.getByRole('main')).toContainText('14 січня');
  });

  test('D-650 D-651 повтор: перші спроби падають → FAILED, повтор через 1 с → SENT, у скриньці без дублів', async ({
    page,
    readMail,
  }) => {
    // Обидві перші спроби (лист філії і лист клієнту паралельно) падають.
    const fail = await page.request.post(`${API_URL}/__test__/mail/fail`, { data: { count: 2 } });
    expect(fail.status()).toBe(204);
    await walkToReview(page, { email: 'olena@gmail.com' });
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');

    await expect
      .poll(() => log(page))
      .toEqual([
        'booking-created-admin obolon@autohex.local FAILED',
        'booking-created-customer olena@gmail.com FAILED',
      ]);
    expect(await readMail()).toEqual([]);
    // Повтор (пауза 1 с) — той самий рядок журналу стає SENT, листів рівно по одному.
    await expect
      .poll(() => log(page), { timeout: 10_000 })
      .toEqual([
        'booking-created-admin obolon@autohex.local SENT',
        'booking-created-customer olena@gmail.com SENT',
      ]);
    const mails = await readMail();
    expect(mails.map((m) => m.to).sort()).toEqual(['obolon@autohex.local', 'olena@gmail.com']);
    // Заявка одна, NEW.
    const rows = await dbBookings(page.request);
    expect(rows.map((r) => `${r.number} ${r.status}`)).toEqual(['1 NEW']);
  });

  test('AC-M6-03 пошта лежить довше — друга спроба теж падає, третя (через 1+5 с) доходить; клієнт бачить звичайний успіх', async ({
    page,
    readMail,
  }) => {
    // Без email: лише лист філії; падають спроба 1 і повтор через 1 с, повтор через 5 с — успіх.
    await page.request.post(`${API_URL}/__test__/mail/fail`, { data: { count: 2 } });
    await walkToReview(page);
    const started = Date.now();
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    // Збій пошти не затримує відповідь клієнту.
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(await visibleText(page.getByRole('main'))).not.toMatch(TECH_WORDS);
    await expect(page.getByRole('main')).not.toContainText(/лист|пошт|помилк/i);

    await expect
      .poll(() => log(page))
      .toEqual(['booking-created-admin obolon@autohex.local FAILED']);
    await page.waitForTimeout(2_500);
    // Після першого повтору (1 с) — все ще FAILED, листа немає.
    expect(await log(page)).toEqual(['booking-created-admin obolon@autohex.local FAILED']);
    expect(await readMail()).toEqual([]);
    await expect
      .poll(() => log(page), { timeout: 15_000 })
      .toEqual(['booking-created-admin obolon@autohex.local SENT']);
    expect((await readMail()).length).toBe(1);
  });

  test('M6 екранування: <script> і HTML у полях клієнта показуються текстом і не виконуються', async ({
    page,
    readMail,
  }, testInfo) => {
    const name = '<script>alert(1)</script>';
    const model = '<img src=x onerror=alert(2)>';
    const comment = '<b>жирний</b> "лапки" & \'апостроф\'\n<a href="https://evil.example">клік</a>';
    await walkWith(page, { ...OLENA, name, model, email: 'olena@gmail.com', comment });
    // Перевірка в майстрі теж показує текст, а не розмітку.
    await expect(page.getByRole('main')).toContainText(name);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    await expect.poll(async () => (await readMail()).length).toBe(2);
    const mails = await readMail();

    for (const mail of mails) {
      const html = mail.html;
      expect(html).not.toContain('<script>alert');
      expect(html).not.toContain('<img src=x');
      expect(html).not.toContain('<b>жирний');
      expect(html).not.toContain('href="https://evil.example"');
      expect(mail.subject).not.toMatch(/[<>]/);
    }
    const admin = mails.find((m) => m.to === 'obolon@autohex.local');
    expect(admin?.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(admin?.html).toContain('&lt;img src=x onerror=alert(2)&gt;');

    // Відкриваємо HTML листа філії: жодного діалогу, жодних елементів з даних клієнта.
    const dialogs: string[] = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await openMail(page, admin);
    await expect(page.locator('script')).toHaveCount(0);
    await expect(page.locator('img')).toHaveCount(0);
    await expect(page.locator('b')).toHaveCount(0);
    await expect(page.locator('a[href*="evil"]')).toHaveCount(0);
    const body = await visibleText(page.locator('body'));
    expect(body).toContain(name);
    expect(body).toContain(`Toyota ${model}`);
    expect(body).toContain('<b>жирний</b> "лапки" & \'апостроф\'');
    expect(body).toContain('<a href="https://evil.example">клік</a>');
    expect(dialogs).toEqual([]);
    await saveScreenshot(page, testInfo, 'M6', 'M6-escaped-admin-mail');

    const customer = mails.find((m) => m.to === 'olena@gmail.com');
    await openMail(page, customer);
    await expect(page.locator('img, script')).toHaveCount(0);
    expect(await visibleText(page.locator('body'))).toContain(`Toyota ${model}`);
    expect(dialogs).toEqual([]);
  });

  test('M6 вигляд листів на ширині вікна: без прокрутки вбік, axe, 16 px, кнопки ≥ 48', async ({
    page,
    readMail,
  }, testInfo) => {
    // Довгі ім’я, авто, коментар, три послуги і звичайний email на 25 символів — для 360 px.
    // Заявка — напряму POST /bookings: майстер (M3) перевірено вище, тут лише листи.
    const res = await page.request.post(`${API_URL}/bookings`, {
      headers: { [TEST_NOW_HEADER]: TEST_NOW },
      data: {
        branchSlug: 'obolon',
        serviceSlugs: ['brake-pads-front', 'oil-change', 'wheel-alignment-3d'],
        startsAt: '2027-01-14T10:00:00+02:00',
        customer: {
          name: 'Олександра-Вікторія Костянтинівна Шевченко-Квітка',
          phone: '0671234567',
          email: LONG_EMAIL,
        },
        car: {
          make: 'Mercedes-Benz',
          model: 'Land Cruiser Prado 150',
          year: 2016,
          plate: 'АА1234ВВ',
        },
        comment:
          'Стукіт у передній підвісці на нерівностях, особливо зранку; ' +
          'також загорівся індикатор тиску в шинах після заміни коліс',
        consent: true,
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    await expect.poll(async () => (await readMail()).length).toBe(2);
    const mails = await readMail();

    for (const [to, name, buttons] of [
      ['obolon@autohex.local', 'M6-mail-admin-long', ['Відкрити заявку']],
      [LONG_EMAIL, 'M6-mail-customer-long', ['Переглянути запис', 'Маршрут']],
    ] as const) {
      await openMail(
        page,
        mails.find((m) => m.to === to),
      );
      await checkMailLayout(page, testInfo, name);
      for (const b of buttons) {
        const box = await page.getByRole('link', { name: b }).boundingBox();
        expect(box?.height ?? 0, `«${b}» висота`).toBeGreaterThanOrEqual(48);
        expect(box?.width ?? 0, `«${b}» ширина`).toBeGreaterThanOrEqual(48);
      }
    }
  });
  test('M6 найгірший випадок: email на 48 символів і довга адреса філії — листи без прокрутки вбік, tel: крупні', async ({
    page,
    readMail,
  }, testInfo) => {
    // Довга адреса з неподільним «словом» — напряму в тестовій базі (сід поверне beforeEach наступного тесту).
    const longAddress =
      'просп. Степана Бандери, 15-А, корпус 4, секція 2, ТЦ «Автомобільний», ' +
      'в’їзд-з-боку-Північного-мосту-через-шлагбаум-№3';
    const db = new pg.Client({
      connectionString:
        process.env.TEST_DATABASE_URL ?? 'postgresql://autohex:autohex@localhost:5432/autohex_test',
    });
    await db.connect();
    try {
      const upd = await db.query('UPDATE "Branch" SET address = $1 WHERE slug = $2', [
        longAddress,
        'obolon',
      ]);
      expect(upd.rowCount).toBe(1);
    } finally {
      await db.end();
    }
    const email = 'oleksandra.viktoriia.kostiantynivna@example.com';
    const res = await page.request.post(`${API_URL}/bookings`, {
      headers: { [TEST_NOW_HEADER]: TEST_NOW },
      data: {
        branchSlug: 'obolon',
        serviceSlugs: ['pdr-dent-removal', 'oil-change'],
        startsAt: '2027-01-14T10:00:00+02:00',
        customer: { name: 'Олександра-Вікторія Шевченко-Квітка', phone: '0671234567', email },
        car: { make: 'Mercedes-Benz', model: 'GLE-Coupe-AMG-63S-4MATIC+', year: 2021 },
        consent: true,
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    await expect.poll(async () => (await readMail()).length).toBe(2);
    const mails = await readMail();

    for (const [to, name, phone] of [
      ['obolon@autohex.local', 'M6-mail-admin-worst', '+380 67 123 45 67'],
      [email, 'M6-mail-customer-worst', null],
    ] as const) {
      const mail = mails.find((m) => m.to === to);
      await openMail(page, mail);
      await checkMailLayout(page, testInfo, name);
      const body = plain(await visibleText(page.locator('body')));
      if (to === email) expect(body.replace(/\s+/g, ' ')).toContain(longAddress);
      else expect(body.replace(/\s+/g, '')).toContain(email);
      // Сума з видимим пробілом перед «₴» (D-661): у HTML — не U+202F.
      expect(mail?.html).not.toContain(' ₴');
      // tel: — одне крупне посилання в кожному листі, з правильним номером.
      const tel = page.locator('a[href^="tel:"]');
      await expect(tel).toHaveCount(1);
      await expect(tel).toHaveAttribute(
        'href',
        to === email ? /^tel:\+380\d{9}$/ : 'tel:+380671234567',
      );
      if (phone) await expect(tel).toHaveText(phone);
      const box = await tel.boundingBox();
      testInfo.annotations.push({
        type: `${name}: tel:`,
        description: `${Math.round(box?.width ?? 0)}×${Math.round(box?.height ?? 0)}`,
      });
      expect(box?.height ?? 0, 'tel: висота ≥ 44').toBeGreaterThanOrEqual(44);
      const vw = page.viewportSize()?.width ?? 0;
      expect((box?.x ?? 0) + (box?.width ?? 0), 'tel: у межах екрана').toBeLessThanOrEqual(vw);
    }
  });
});
