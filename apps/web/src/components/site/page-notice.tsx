import type { ReactNode } from 'react';
import { Phone } from 'lucide-react';
import { Icon } from '@/components/ui/icon';
import { contactPhone } from '@/lib/site';

/**
 * Службова сторінка (404, помилка): заголовок, 1–2 речення і дії. Компактно, під шапкою,
 * без ілюстрацій; телефон — запасний шлях записатися, якщо сайт підвів.
 */
export function PageNotice({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    // flex-1: коротка сторінка тягне підвал донизу вікна (body — flex-колонка в layout.tsx).
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-12 sm:px-6 lg:px-12 lg:py-24 xl:px-0">
      <div className="flex max-w-2xl flex-col gap-6">
        <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">{title}</h1>
        <div className="max-w-[68ch] text-lg">{children}</div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-4">{actions}</div>
        <a
          href={contactPhone.href}
          className="flex min-h-12 items-center gap-2 self-start text-lg font-semibold"
        >
          <Icon icon={Phone} />
          <span>
            Записатися телефоном: <span className="whitespace-nowrap">{contactPhone.display}</span>
          </span>
        </a>
      </div>
    </main>
  );
}
