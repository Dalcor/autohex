'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const carMakes = [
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
].map((m) => ({ value: m, label: m }));

/** Поля кроку «Авто і контакти»: Select, Textarea з лічильником, Checkbox згоди. */
export function FormDemo() {
  const [make, setMake] = useState<string>();
  const [consent, setConsent] = useState(false);
  return (
    <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
      <Select
        label="Марка"
        placeholder="Оберіть марку"
        options={[...carMakes, { value: 'other', label: 'Інша' }]}
        value={make}
        onValueChange={setMake}
      />
      <Select
        label="Рік випуску"
        optional
        placeholder="Оберіть рік"
        options={['2024', '2020', '2016', '2012'].map((y) => ({ value: y, label: y }))}
        error="Рік — від 1980 до 2028"
      />
      <Textarea
        className="sm:col-span-2"
        label="Що відбувається з авто"
        optional
        maxLength={500}
        placeholder="Скрипить під час гальмування, сильніше на холодну"
        hint="Майстер прочитає перед візитом"
      />
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Checkbox
          checked={consent}
          onCheckedChange={setConsent}
          label="Погоджуюся на обробку персональних даних для запису"
        />
        <Link
          href="/privacy"
          className="flex min-h-12 items-center self-start pl-12 font-semibold underline underline-offset-4"
        >
          Політика конфіденційності
        </Link>
        <Checkbox
          label="Погоджуюся на обробку персональних даних для запису"
          error="Потрібна ваша згода на обробку даних"
        />
      </div>
    </div>
  );
}
