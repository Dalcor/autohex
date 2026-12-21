'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';

/** Марка → типова модель для підказки формату «Напр. Octavia» у полі «Модель». */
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
const carMakes = Object.keys(modelExample).map((m) => ({ value: m, label: m }));

/**
 * Поля кроку «Авто і контакти» в порядку майстра M3: марка → модель → рік → держномер, коментар, згода.
 * Марка й модель показані в стані помилки після невдалої відправки.
 */
export function FormDemo() {
  // '' а не undefined: Radix Select лишається контрольованим від першого рендера (порожньо = плейсхолдер).
  const [make, setMake] = useState('');
  const [consent, setConsent] = useState(false);
  return (
    <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
      <Select
        label="Марка"
        placeholder="Оберіть марку"
        options={[...carMakes, { value: 'other', label: 'Інша' }]}
        value={make}
        onValueChange={setMake}
        error={make ? undefined : 'Оберіть марку авто'}
      />
      <TextField
        label="Модель"
        placeholder={`Напр. ${modelExample[make] ?? 'Octavia'}`}
        error="Вкажіть модель авто"
      />
      <Select
        label="Рік випуску"
        optional
        placeholder="Оберіть рік"
        options={['2024', '2020', '2016', '2012'].map((y) => ({ value: y, label: y }))}
      />
      <TextField label="Держномер" optional placeholder="Напр. АА 1234 ВВ" />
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
          after={
            <Link
              href="/privacy"
              className="flex min-h-12 items-center self-start font-semibold underline underline-offset-4"
            >
              Політика конфіденційності
            </Link>
          }
        />
        <Checkbox
          label="Погоджуюся на обробку персональних даних для запису"
          error="Потрібна ваша згода на обробку даних"
        />
      </div>
    </div>
  );
}
