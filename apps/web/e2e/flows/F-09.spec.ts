import type { SlotsResponse } from '@autohex/contracts';
import { expect, test } from '../fixtures';
import { bookingShot, checkService, draftOf, expectStep, plain, primary } from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

/** F-09. Швидкий запис з головної (M0 → M3): «Запис за хвилину», табло вільного часу, смуга симптомів. */
test.describe('F-09 Швидкий запис з головної', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-09 AC-M0-08 Позняки + колодки + олива → «Робота від 1 150 ₴…» → майстер на «Дата і час» з обраними', async ({
    page,
  }, testInfo) => {
    // Крок 1: секція за якорем #book; кнопка героя веде прямо в майстер (AC-M0-02, D-044).
    await page.goto('/');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Записатися на ремонт' }),
    ).toHaveAttribute('href', '/booking');
    await page.goto('/#book');
    const form = page.getByRole('form', { name: 'Запис за хвилину' });
    await expect(form).toBeInViewport();

    await form.getByText('Позняки', { exact: true }).click();
    await form.getByText('Гальмівні колодки').click();
    await form.getByText('Заміна оливи').click();
    await expect
      .poll(async () => plain(await form.innerText()))
      .toContain('Робота від 1 150 ₴, близько 1 год 15 хв');
    const choose = form.getByRole('link', { name: 'Обрати час' });
    await expect(choose).toHaveAttribute(
      'href',
      '/booking?branch=pozniaky&service=brake-pads-front&service=oil-change',
    );
    await saveScreenshot(page, testInfo, 'M3', 'F-09-home-quick-booking', { fullPage: false });

    await choose.click();
    await expectStep(page, 'time', 'Дата і час');
    await expect
      .poll(async () => {
        const d = await draftOf(page);
        return [d?.branchSlug, d?.serviceSlugs];
      })
      .toEqual(['pozniaky', ['brake-pads-front', 'oil-change']]);
    // Далі як F-02 з кроку 4: сітка часу Позняків на сьогодні.
    await expect(page.getByTestId('slot').first()).toHaveText('11:30');
    await bookingShot(page, testInfo, 'F-09-booking-time');
  });

  test('F-09 AC-M0-09 рядок «Позняки — сьогодні, 11:30» у герої → «Послуги» з обраними філією і часом', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    const slots = page.getByTestId('hero-slots');
    await expect(slots.getByRole('heading', { name: 'Найближчий вільний час' })).toBeVisible();
    // Кожна активна філія — свій найближчий слот.
    for (const name of ['Оболонь', 'Позняки', 'Теремки']) {
      await expect(
        slots.getByRole('link', { name: new RegExp(`^${name}\\s*сьогодні, 11:30`) }),
      ).toBeVisible();
    }
    await saveScreenshot(page, testInfo, 'M3', 'F-09-hero-slots', { fullPage: false });
    const row = slots.getByRole('link', { name: /^Позняки/ });
    await expect(row).toHaveAttribute(
      'href',
      '/booking?branch=pozniaky&slot=2027-01-13T11%3A30%3A00%2B02%3A00',
    );
    await row.click();
    await expectStep(page, 'services', 'Послуги');
    await expect
      .poll(async () => {
        const d = await draftOf(page);
        return [d?.branchSlug, d?.startsAt];
      })
      .toEqual(['pozniaky', '2027-01-13T11:30:00+02:00']);
    // Час уже обрано: після послуг «Далі» показує його на «Дата і час».
    await checkService(page, /^Заміна моторної оливи/);
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('time-summary')).toHaveText(
      'AutoHex Позняки, ср, 13 січня, 11:30',
    );
  });

  test('F-09 AC-M0-09 у філії немає слотів на 30 днів — «немає вільного часу, подзвоніть» з tel:', async ({
    page,
  }, testInfo) => {
    await page.route('**/api/branches/teremky/slots**', async (route) => {
      const res = await route.fetch();
      const body = (await res.json()) as SlotsResponse;
      const full: SlotsResponse = {
        ...body,
        days: body.days.map((d) => ({
          ...d,
          slots: d.slots.map((s) => ({ ...s, available: false })),
        })),
      };
      await route.fulfill({ response: res, json: full });
    });
    await page.goto('/');
    const slots = page.getByTestId('hero-slots');
    const call = slots.getByRole('link', { name: 'немає вільного часу, подзвоніть' });
    await expect(call).toHaveAttribute('href', 'tel:+380443341292');
    // Філія без часу — останньою, філії з часом — вище.
    await expect(slots.getByRole('listitem').last()).toContainText('Теремки');
    // Кнопка в секції «Філії» — без часу.
    await expect(
      page
        .getByTestId('home-branches')
        .getByTestId('branch-teremky')
        .getByRole('link', { name: 'Записатися сюди' }),
    ).toHaveAttribute('href', '/booking?branch=teremky');
    await saveScreenshot(page, testInfo, 'M3', 'F-09-hero-slots-call', { fullPage: false });
  });

  test('F-09 AC-M0-10 «Горить Check Engine» → огляд обрано, у коментарі — симптом', async ({
    page,
  }) => {
    await page.goto('/');
    const link = page.getByRole('main').getByRole('link', { name: 'Горить Check Engine' });
    await expect(link).toHaveAttribute(
      'href',
      '/booking?service=diagnostics-general&symptom=check-engine',
    );
    await link.click();
    await expectStep(page, 'branch', 'Філія');
    await expect
      .poll(async () => {
        const d = await draftOf(page);
        return [d?.serviceSlugs, d?.details.comment];
      })
      .toEqual([['diagnostics-general'], 'Горить Check Engine']);
    await page.getByRole('radio', { name: /AutoHex Оболонь/ }).check();
    await primary(page).click();
    await expectStep(page, 'services', 'Послуги');
    await expect(
      page.getByRole('checkbox', { name: /^Не знаю, потрібна діагностика/ }),
    ).toBeChecked();
  });

  test('F-09 AC-M0-10 «Скрипить під час гальмування» → коментар у формі «Авто і контакти»', async ({
    page,
  }) => {
    await page.goto('/booking?service=diagnostics-general&symptom=brake-squeal&branch=obolon');
    await expectStep(page, 'time', 'Дата і час');
    await page.getByTestId('slot').first().click();
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await expect(page.getByLabel(/Що відбувається з авто/)).toHaveValue(
      'Скрипить під час гальмування',
    );
  });
});
