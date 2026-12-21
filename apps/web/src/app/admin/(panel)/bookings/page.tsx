import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Заявки' };

/**
 * `/admin/bookings` — сюди веде вхід (AC-M4-01). Список заявок, фільтри і стани будує M5 у цьому ж файлі;
 * у M4 тут лише заголовок розділу і пояснення (D-404).
 */
export default function AdminBookingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">Заявки</h1>
      <Card className="max-w-2xl">
        <p>Список заявок з сайту з’явиться тут разом з модулем заявок (M5).</p>
        <p className="mt-2 text-ink-muted">
          Вхід і вихід уже працюють: ця сторінка відкривається лише після входу.
        </p>
      </Card>
    </div>
  );
}
