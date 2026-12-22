'use client';

import {
  bookingDetailsSchema,
  formatUaPhone,
  type BookingDetails,
  type BookingDetailsInput,
} from '@autohex/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { useBookingDraft } from '@/lib/booking/store';
import type { StepProps } from './step-props';
import { WizardBar } from './wizard-bar';

/** Популярні марки в Україні (за кількістю авто на дорогах), далі — «Інша» з власним полем. */
export const CAR_MAKES = [
  'Toyota',
  'Volkswagen',
  'Skoda',
  'Renault',
  'Hyundai',
  'Kia',
  'Nissan',
  'Ford',
  'BMW',
  'Mercedes-Benz',
  'Audi',
  'Mazda',
  'Mitsubishi',
  'Honda',
  'Chevrolet',
  'Peugeot',
  'Opel',
  'Lexus',
  'Daewoo',
  'ЗАЗ',
] as const;
const OTHER = 'other';
const makeOptions = [
  ...CAR_MAKES.map((m) => ({ value: m, label: m })),
  { value: OTHER, label: 'Інша' },
];

/** Марка → типова модель для підказки формату «Напр. Corolla» (design-r2 M0). */
const modelExample: Record<string, string> = {
  Toyota: 'Corolla',
  Volkswagen: 'Golf',
  Skoda: 'Octavia',
  Renault: 'Megane',
  Hyundai: 'Tucson',
  Kia: 'Sportage',
  Nissan: 'Qashqai',
  Ford: 'Focus',
  BMW: 'X3',
  'Mercedes-Benz': 'E 220',
  Audi: 'A4',
  Mazda: 'CX-5',
};

const isKnownMake = (m: string) => (CAR_MAKES as readonly string[]).includes(m);

/** Порядок полів на екрані — у ньому ж шукаємо перше поле з помилкою для фокусу (AC-M3-02). */
function fieldOrder(otherMake: boolean): [string, string][] {
  return [
    ['customer.name', 'customer-name'],
    ['customer.phone', 'customer-phone'],
    ['customer.email', 'customer-email'],
    ['car.make', otherMake ? 'car-make-other' : 'car-make'],
    ['car.model', 'car-model'],
    ['car.year', 'car-year'],
    ['car.plate', 'car-plate'],
    ['comment', 'comment'],
    ['consent', 'consent'],
  ];
}

function errorAt(errors: FieldErrors<BookingDetailsInput>, path: string): string | undefined {
  let node: unknown = errors;
  for (const key of path.split('.')) {
    node =
      typeof node === 'object' && node !== null
        ? (node as Record<string, unknown>)[key]
        : undefined;
  }
  const message = (node as { message?: unknown } | undefined)?.message;
  return typeof message === 'string' ? message : undefined;
}

/**
 * Крок 4 «Авто і контакти» (docs/spec.md, M3): RHF + та сама Zod-схема, що в API.
 * Помилки — під полями, після невдалого «Далі» фокус на першому полі з помилкою; запиту на сервер немає.
 * Значення одразу пишуться в стан майстра — повернення назад їх не губить.
 */
export function StepDetails({ onNext, onBack }: StepProps) {
  const stored = useBookingDraft((s) => s.details);
  const setDetails = useBookingDraft((s) => s.setDetails);
  /** Щойно обрали «Інша» — після закриття списку фокус іде в поле «Яка марка». */
  const focusOtherMake = useRef(false);
  const [otherMake, setOtherMake] = useState(
    () => Boolean(stored.car.make) && !isKnownMake(stored.car.make),
  );

  const form = useForm<BookingDetailsInput, unknown, BookingDetails>({
    resolver: zodResolver(bookingDetailsSchema),
    defaultValues: stored,
    shouldFocusError: false,
  });
  const { register, control, handleSubmit, setValue, trigger, formState } = form;
  const errors = formState.errors;
  const err = (path: string) => errorAt(errors, path);

  useEffect(
    () =>
      form.subscribe({
        formState: { values: true },
        callback: ({ values }) => setDetails(values),
      }),
    [form, setDetails],
  );

  const make = useWatch({ control, name: 'car.make' });

  const focusFirstError = (e: FieldErrors<BookingDetailsInput>) => {
    const first = fieldOrder(otherMake).find(([path]) => errorAt(e, path));
    const el = first && document.getElementById(first[1]);
    if (!el) return;
    // Фокус без браузерної прокрутки (вона ставить поле впритул до краю — під липку шапку сайту),
    // потім поле — в центр вікна, разом з підписом над ним.
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center' });
  };

  const phone = register('customer.phone', {
    onBlur: (e: { target: { value: string } }) => {
      const formatted = formatUaPhone(e.target.value);
      setValue('customer.phone', formatted);
      // Після маски одразу перевіряємо, щоб «+380 67 123 45 67» прибрав стару помилку (AC-M3-03).
      if (formatted || formState.isSubmitted) void trigger('customer.phone');
    },
  });

  return (
    <form
      noValidate
      aria-label="Авто і контакти"
      onSubmit={handleSubmit(() => onNext(), focusFirstError)}
      className="flex flex-1 flex-col"
    >
      {/* Щільніше на телефоні (D-742): поля 16 px між собою, 24 між групами; на ≥ sm — як було. */}
      <div className="flex flex-col gap-6 sm:gap-8">
        <fieldset className="grid gap-4 sm:grid-cols-2 sm:gap-6">
          <legend className="mb-2 text-lg font-bold sm:mb-4 sm:text-xl">Ваші контакти</legend>
          <TextField
            id="customer-name"
            label="Ім’я"
            autoComplete="given-name"
            error={err('customer.name')}
            {...register('customer.name')}
          />
          <TextField
            id="customer-phone"
            label="Телефон"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="Напр. 067 123 45 67"
            hint="Подзвонимо, щоб підтвердити запис"
            error={err('customer.phone')}
            {...phone}
          />
          <TextField
            id="customer-email"
            className="sm:col-span-2"
            label="Email"
            optional
            type="email"
            inputMode="email"
            autoComplete="email"
            hint="Надішлемо копію запису"
            error={err('customer.email')}
            {...register('customer.email')}
          />
        </fieldset>

        {/* Марка+модель і рік+номер — парами в рядок і на 360 px: поля короткі (D-742). */}
        <fieldset className="grid grid-cols-2 gap-4 sm:gap-6">
          <legend className="mb-2 text-lg font-bold sm:mb-4 sm:text-xl">Авто</legend>
          <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
            <Select
              id="car-make"
              label="Марка"
              placeholder={
                <>
                  <span className="sm:hidden">Оберіть</span>
                  <span className="hidden sm:inline">Оберіть марку</span>
                </>
              }
              options={makeOptions}
              value={otherMake ? OTHER : isKnownMake(make) ? make : ''}
              onValueChange={(v) => {
                if (v === OTHER) {
                  setOtherMake(true);
                  setValue('car.make', '');
                  focusOtherMake.current = true;
                  return;
                }
                setOtherMake(false);
                setValue('car.make', v, { shouldValidate: formState.isSubmitted });
              }}
              error={otherMake ? undefined : err('car.make')}
              onCloseAutoFocus={(e) => {
                // Radix повертає фокус на список уже після вибору — перехоплюємо і ведемо в «Яка марка».
                if (!focusOtherMake.current) return;
                focusOtherMake.current = false;
                e.preventDefault();
                document.getElementById('car-make-other')?.focus();
              }}
            />
            {otherMake && (
              <TextField
                id="car-make-other"
                label="Яка марка"
                placeholder="Напр. Geely"
                error={err('car.make')}
                {...register('car.make')}
              />
            )}
          </div>
          <TextField
            id="car-model"
            className="min-w-0"
            label="Модель"
            placeholder={`Напр. ${modelExample[make] ?? 'Octavia'}`}
            error={err('car.model')}
            {...register('car.model')}
          />
          <TextField
            id="car-year"
            className="min-w-0 self-end"
            label="Рік випуску"
            optional
            inputMode="numeric"
            maxLength={4}
            placeholder="Напр. 2016"
            error={err('car.year')}
            {...register('car.year')}
          />
          <TextField
            id="car-plate"
            className="min-w-0 self-end"
            label="Держномер"
            optional
            autoCapitalize="characters"
            placeholder="АА 1234 ВВ"
            error={err('car.plate')}
            {...register('car.plate')}
          />
        </fieldset>

        <Textarea
          id="comment"
          label="Що відбувається з авто"
          optional
          maxLength={500}
          rows={3}
          hint="Майстер прочитає перед візитом"
          error={err('comment')}
          {...register('comment')}
        />

        <Controller
          control={control}
          name="consent"
          render={({ field }) => (
            <Checkbox
              id="consent"
              ref={field.ref}
              checked={field.value === true}
              onCheckedChange={(v) => field.onChange(v)}
              label="Погоджуюся на обробку персональних даних для запису"
              error={err('consent')}
              after={
                <Link
                  href="/privacy"
                  target="_blank"
                  className="flex min-h-12 items-center self-start font-semibold underline underline-offset-4"
                >
                  Політика конфіденційності
                </Link>
              }
            />
          )}
        />

        {/* Honeypot (docs/spec.md, 0.5): людина його не бачить і не потрапляє в нього з клавіатури. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Website
            <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
          </label>
        </div>
      </div>

      <WizardBar sticky={false} onBack={onBack} primaryType="submit" onPrimary={() => undefined} />
    </form>
  );
}
