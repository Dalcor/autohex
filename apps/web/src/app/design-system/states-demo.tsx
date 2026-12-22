'use client';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { SuccessNote } from '@/components/ui/success-note';

/** Чотири обов’язкові стани (скіл ui-states) на прикладі запису. */
export function StatesDemo() {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-2">
        <h3 className="font-semibold">Завантаження: скелетон рядків прайсу</h3>
        {[0, 1, 2].map((i) => (
          // Та сама структура, що в LinkCard: ціна на першому рядку, місце під стрілку.
          <div key={i} className="flex items-start gap-4 border-b border-line py-4">
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-5 w-16" />
            <span aria-hidden className="size-5 shrink-0" />
          </div>
        ))}
        <h3 className="mt-4 font-semibold">Кнопка під час відправки</h3>
        <div>
          <Button loading>Підтвердити запис</Button>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-semibold">Порожній</h3>
        <EmptyState
          message="На цей день вільного часу немає. Найближчий вільний: пт, 15 січня, 08:00."
          action={<Button variant="secondary">Обрати пт, 15 січня</Button>}
        />
        <h3 className="mt-4 font-semibold">Помилка на місці даних</h3>
        <InlineError
          message="Не вдалося завантажити ціни. Перевірте інтернет."
          onRetry={() => undefined}
        />
        <h3 className="mt-4 font-semibold">Успіх</h3>
        <SuccessNote title="Ви записані. Номер запису AH‑1042">
          Адміністратор передзвонить протягом 30 хвилин і підтвердить час.
        </SuccessNote>
      </div>
    </div>
  );
}
