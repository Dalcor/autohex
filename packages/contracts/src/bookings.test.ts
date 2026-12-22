import { describe, expect, it } from 'vitest';
import {
  bookingDetailsSchema,
  createBookingSchema,
  formatUaPhone,
  normalizeUaPhone,
  slotsQuerySchema,
  formatNearestSlots,
  nearestFreeSlots,
  slotTakenMessage,
  type SlotDay,
} from './bookings';

const valid = {
  branchSlug: 'obolon',
  serviceSlugs: ['brake-pads-front', 'oil-change'],
  startsAt: '2027-01-14T10:00:00+02:00',
  customer: { name: 'Олена', phone: '+380 67 123 45 67', email: '' },
  car: { make: 'Toyota', model: 'Corolla', year: '2016', plate: '' },
  comment: '',
  consent: true,
};

describe('телефон', () => {
  it('AC-M3-03 «067 123 45 67» → «+380 67 123 45 67» і проходить валідацію', () => {
    expect(formatUaPhone('067 123 45 67')).toBe('+380 67 123 45 67');
    expect(normalizeUaPhone('067 123 45 67')).toBe('+380671234567');
    expect(normalizeUaPhone('+38 (067) 123-45-67')).toBe('+380671234567');
    const r = bookingDetailsSchema.shape.customer.safeParse({
      name: 'Олена',
      phone: formatUaPhone('067 123 45 67'),
    });
    expect(r.success && r.data.phone).toBe('+380671234567');
  });

  it('нерозпізнаний номер лишається як є і не проходить з людським текстом', () => {
    expect(formatUaPhone('12345')).toBe('12345');
    const r = bookingDetailsSchema.shape.customer.safeParse({ name: 'О', phone: '12345' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Вкажіть номер у форматі +380 XX XXX XX XX');
  });
});

describe('createBookingSchema', () => {
  it('валідне тіло: порожні необов’язкові поля → undefined, рік — число, послуги без дублів', () => {
    const data = createBookingSchema.parse({
      ...valid,
      serviceSlugs: ['oil-change', 'oil-change', 'brake-pads-front'],
    });
    expect(data.customer).toEqual({ name: 'Олена', phone: '+380671234567', email: undefined });
    expect(data.car).toEqual({ make: 'Toyota', model: 'Corolla', year: 2016, plate: undefined });
    expect(data.comment).toBeUndefined();
    expect(data.serviceSlugs).toEqual(['oil-change', 'brake-pads-front']);
  });

  it('AC-M3-02 порожня форма: повідомлення українською під ім’ям, телефоном, маркою, моделлю і згодою', () => {
    const r = bookingDetailsSchema.safeParse({
      customer: { name: '', phone: '', email: '' },
      car: { make: '', model: '', year: '', plate: '' },
      comment: '',
      consent: false,
    });
    expect(r.success).toBe(false);
    const byPath = Object.fromEntries(
      (r.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]),
    );
    expect(byPath).toEqual({
      'customer.name': 'Вкажіть ім’я',
      'customer.phone': 'Вкажіть номер телефону',
      'car.make': 'Вкажіть марку авто',
      'car.model': 'Вкажіть модель авто',
      consent: 'Потрібна ваша згода на обробку даних',
    });
  });

  it('рік 1980…наступний, коментар до 500 символів, email за форматом', () => {
    const next = new Date().getFullYear() + 1;
    const year = (y: unknown) =>
      createBookingSchema.safeParse({ ...valid, car: { ...valid.car, year: y } }).success;
    expect(year('1979')).toBe(false);
    expect(year(1980)).toBe(true);
    expect(year(String(next))).toBe(true);
    expect(year(next + 1)).toBe(false);
    expect(year('рік')).toBe(false);
    expect(createBookingSchema.safeParse({ ...valid, comment: 'а'.repeat(501) }).success).toBe(
      false,
    );
    expect(
      createBookingSchema.safeParse({ ...valid, customer: { ...valid.customer, email: 'olena@' } })
        .success,
    ).toBe(false);
  });

  it('1…10 послуг, час — ISO з поясом', () => {
    expect(createBookingSchema.safeParse({ ...valid, serviceSlugs: [] }).success).toBe(false);
    const eleven = Array.from({ length: 11 }, (_, i) => `s${i}`);
    expect(createBookingSchema.safeParse({ ...valid, serviceSlugs: eleven }).success).toBe(false);
    expect(createBookingSchema.safeParse({ ...valid, startsAt: '2027-01-14 10:00' }).success).toBe(
      false,
    );
  });
});

describe('slotsQuerySchema і тексти', () => {
  it('days за замовчуванням 14, межі 1…31, дата — справжня', () => {
    expect(slotsQuerySchema.parse({})).toEqual({ days: 14 });
    expect(slotsQuerySchema.parse({ from: '2027-01-14', days: '31' })).toEqual({
      from: '2027-01-14',
      days: 31,
    });
    expect(slotsQuerySchema.safeParse({ days: '32' }).success).toBe(false);
    expect(slotsQuerySchema.safeParse({ from: '2027-02-30' }).success).toBe(false);
  });

  it('AC-M3-05 текст конфлікту з найближчими вільними', () => {
    expect(slotTakenMessage('10:30, 11:00')).toBe(
      'Цей час щойно зайняли. Оберіть інший — найближчі вільні: 10:30, 11:00.',
    );
    expect(slotTakenMessage('')).toBe('Цей час щойно зайняли. Оберіть інший.');
  });

  const day = (date: string, times: [string, boolean][]): SlotDay => ({
    date,
    isWorkingDay: true,
    slots: times.map(([t, available]) => ({ startsAt: `${date}T${t}:00+02:00`, available })),
  });

  it('AC-M3-06 найближчі вільні після зайнятого — того ж дня лише час, іншого — з днем', () => {
    const days = [
      day('2027-01-14', [
        ['10:00', false],
        ['10:30', true],
        ['11:00', true],
      ]),
    ];
    const nearest = nearestFreeSlots(days, '2027-01-14T10:00:00+02:00');
    expect(nearest).toEqual(['2027-01-14T10:30:00+02:00', '2027-01-14T11:00:00+02:00']);
    expect(formatNearestSlots(nearest, '2027-01-14')).toBe('10:30, 11:00');
  });

  it('найближчі на інших днях групуються за днем; після обраного вільних немає — найближчі взагалі', () => {
    const days = [
      day('2027-01-16', [['15:30', true]]),
      day('2027-01-18', [
        ['08:00', true],
        ['08:30', true],
      ]),
    ];
    const after = nearestFreeSlots(days, '2027-01-16T15:30:00+02:00');
    expect(formatNearestSlots(after, '2027-01-16')).toBe('пн, 18 січня: 08:00, 08:30');
    const mixed = nearestFreeSlots(days, '2027-01-16T15:00:00+02:00');
    expect(formatNearestSlots(mixed, '2027-01-16')).toBe('15:30; пн, 18 січня: 08:00');
    expect(nearestFreeSlots(days, '2027-02-01T10:00:00+02:00')).toEqual([
      '2027-01-16T15:30:00+02:00',
      '2027-01-18T08:00:00+02:00',
    ]);
  });
});
