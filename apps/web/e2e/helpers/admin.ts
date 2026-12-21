import { TEST_NOW_HEADER, type AdminBookingList } from '@autohex/contracts';
import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { API_URL, TEST_NOW } from '../fixtures';

export type NewBooking = {
  branchSlug?: string;
  startsAt?: string;
  name?: string;
  phone?: string;
  email?: string;
  services?: string[];
  make?: string;
  model?: string;
  year?: string;
  plate?: string;
  comment?: string;
};

/** Заявка з сайту (POST /bookings, як після F-02): за замовчуванням Олена, Оболонь, чт 10:00, 2 послуги. */
export async function createBooking(request: APIRequestContext, b: NewBooking = {}) {
  const res = await request.post(`${API_URL}/bookings`, {
    headers: { [TEST_NOW_HEADER]: TEST_NOW },
    data: {
      branchSlug: b.branchSlug ?? 'obolon',
      serviceSlugs: b.services ?? ['brake-pads-front', 'oil-change'],
      startsAt: b.startsAt ?? '2027-01-14T10:00:00+02:00',
      customer: { name: b.name ?? 'Олена', phone: b.phone ?? '067 123 45 67', email: b.email },
      car: {
        make: b.make ?? 'Toyota',
        model: b.model ?? 'Corolla',
        year: b.year ?? '2016',
        plate: b.plate,
      },
      comment: b.comment,
      consent: true,
    },
  });
  expect(res.status(), 'POST /bookings').toBe(201);
  return (await res.json()) as { number: string; publicToken: string };
}

/** Список заявок з API від імені адміністратора сторінки (cookie контексту). */
export async function adminList(page: Page, query = ''): Promise<AdminBookingList> {
  const res = await page.request.get(`/api/admin/bookings${query}`);
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as AdminBookingList;
}

/** Рядки заявок, видимі на поточній ширині (на телефоні — список, на десктопі — таблиця). */
export const bookingRows = (page: Page): Locator => page.locator('[data-booking-row]:visible');

/** Таб статусу: «Нові 3». */
export const statusTab = (page: Page, label: string): Locator =>
  page
    .getByRole('navigation', { name: 'Статус заявок' })
    .getByRole('link', { name: new RegExp(`^${label}`) });
