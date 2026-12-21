import type { Metadata } from 'next';
import Link from 'next/link';
import { ServicesCatalog } from '@/components/services/services-catalog';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { Button } from '@/components/ui/button';
import { bookingUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Послуги і ціни',
  description:
    'Прайс AutoHex: діагностика, ТО, гальма, ходова, шини, кондиціонер, електрика, кузов. Ціна роботи і час, запис на потрібну послугу.',
};

/**
 * /services (docs/spec.md, M1): прайс за категоріями. Каркас сторінки — серверний, каталог —
 * клієнтський блок з даними API і чотирма станами (D-105).
 */
export default function ServicesPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-page flex-1 px-4 pt-8 pb-12 sm:px-6 lg:px-12 lg:pt-16 lg:pb-24 xl:px-0">
        <div className="flex max-w-3xl flex-col gap-4">
          <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">
            Послуги і ціни
          </h1>
          <p className="max-w-[68ch] text-lg lg:text-xl">
            Ціна роботи і скільки вона триває. Записатися можна на будь-яку послугу в будь-якій
            філії.
          </p>
        </div>

        <div className="mt-6 lg:mt-8">
          <ServicesCatalog />
        </div>

        <div className="mt-8 flex max-w-3xl flex-col gap-6 lg:mt-12">
          <p className="text-base font-semibold">Ціни за роботу. Запчастини — за чеком або ваші.</p>
          <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-[48ch] text-ink-muted">
              Не знайшли потрібну роботу або не знаєте, що зламалось? Майстер огляне авто
              безкоштовно і назве ціну до початку ремонту.
            </p>
            <Button asChild variant="dark">
              <Link href={bookingUrl({ services: ['diagnostics-general'] })}>
                Записатися на огляд
              </Link>
            </Button>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
