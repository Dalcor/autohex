import Image from 'next/image';
import Link from 'next/link';
import { HydrationBoundary } from '@tanstack/react-query';
import { ArrowRight, Phone } from 'lucide-react';
import { HeroBranches } from '@/components/home/hero-branches';
import { HomeBranches } from '@/components/home/home-branches';
import { QuickBooking } from '@/components/home/quick-booking';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { Button } from '@/components/ui/button';
import { LinkCard } from '@/components/ui/link-card';
import { formatUAH } from '@/lib/format';
import { prefetchBranches } from '@/lib/prefetch';
import { bookingUrl, contactPhone, nearestSlots, popularServices, symptoms } from '@/lib/site';

function serviceBySlug(slug: string) {
  const s = popularServices.find((x) => x.slug === slug);
  if (!s) throw new Error(`Немає послуги ${slug} у демо-даних`);
  return s;
}

const heroPrices = { brakes: serviceBySlug('brake-pads-front'), oil: serviceBySlug('oil-change') };

export default async function HomePage() {
  const branchesState = await prefetchBranches();
  return (
    <HydrationBoundary state={branchesState}>
      <SiteHeader />
      <main>
        {/* Герой: кнопка запису в першому екрані на 360 px + найближчий вільний час по філіях. */}
        <section className="on-dark bg-ink text-paper">
          <div className="mx-auto grid max-w-page gap-8 px-4 pt-8 pb-12 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:px-12 lg:py-24 xl:px-0">
            <div className="flex flex-col gap-4 lg:col-span-7 lg:gap-6">
              <HeroBranches />
              <h1 className="font-display text-display font-semibold lg:text-display-lg">
                Ремонт авто з&nbsp;ціною до&nbsp;приїзду
              </h1>
              <p className="max-w-xl text-lg text-paper/85 lg:text-xl">
                Заміна передніх колодок{' '}
                <span className="font-semibold whitespace-nowrap text-paper">
                  {formatUAH(heroPrices.brakes.priceUah)}
                </span>
                , заміна оливи{' '}
                <span className="font-semibold whitespace-nowrap text-paper">
                  {formatUAH(heroPrices.oil.priceUah, { from: true })}
                </span>
                . У&nbsp;чеку за&nbsp;роботу буде та сама сума.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:gap-4">
                <Button asChild size="lg">
                  <Link href={bookingUrl({})}>Записатися на ремонт</Link>
                </Button>
                <Link
                  href="/services"
                  className="flex min-h-12 items-center justify-center font-semibold underline underline-offset-4 sm:hidden"
                >
                  Послуги і ціни
                </Link>
                {/* Кнопка має власний inline-flex, тому ховаємо обгортку, а не її. */}
                <div className="hidden sm:flex">
                  <Button asChild size="lg" variant="secondary-on-dark">
                    <Link href="/services">Послуги і ціни</Link>
                  </Button>
                </div>
              </div>

              <div className="max-w-xl lg:mt-4">
                <h2 className="text-base font-semibold text-paper/75">Найближчий вільний час</h2>
                <ul className="mt-2 border-t border-paper/20">
                  {nearestSlots.map((s) => (
                    <li key={s.branchSlug}>
                      <Link
                        href={bookingUrl({ branch: s.branchSlug, slot: s.startsAt })}
                        className="group flex min-h-12 items-center gap-4 border-b border-paper/20"
                      >
                        <span className="w-28 shrink-0 font-semibold">{s.branchName}</span>
                        <span className="flex-1 text-lg font-semibold text-accent underline-offset-4 group-hover:underline">
                          {s.label}
                        </span>
                        <ArrowRight
                          aria-hidden
                          className="size-5 text-paper/60 group-hover:text-paper"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="hidden lg:col-span-5 lg:block lg:self-center">
              <Image
                src="/images/home/hero-workshop.webp"
                alt="Майстер AutoHex знімає колесо з авто на підйомнику"
                width={960}
                height={720}
                priority
                sizes="(min-width: 1024px) 480px, 100vw"
                className="aspect-[4/3] w-full rounded-lg object-cover"
              />
            </div>
          </div>
        </section>

        {/* Швидкий запис: секція сама починає запис (D-023). */}
        <section id="book" className="scroll-mt-16 border-b border-line bg-surface lg:scroll-mt-20">
          <div className="mx-auto grid max-w-page gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:px-12 lg:py-16 xl:px-0">
            <div className="flex flex-col gap-4 lg:col-span-4">
              <h2
                id="quick-booking-title"
                className="text-2xl font-bold lg:text-[2rem] lg:leading-tight"
              >
                Запис за хвилину
              </h2>
              <p className="text-lg">
                Оберіть філію і що зробити з&nbsp;авто. Далі покажемо вільний час на 30 днів уперед.
              </p>
              <p className="text-ink-muted">
                Реєстрація не потрібна: досить імені, телефону й&nbsp;авто.
              </p>
            </div>
            <div className="lg:col-span-7 lg:col-start-6">
              <QuickBooking />
            </div>
          </div>
        </section>

        {/* Прайс: заголовок рядком, список на всю ширину у дві колонки на десктопі. */}
        <section className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:px-12 lg:py-24 xl:px-0">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="text-2xl font-bold lg:text-[2rem]">Ціни на роботу</h2>
            <Link
              href="/services"
              className="hidden min-h-12 items-center gap-2 font-semibold underline underline-offset-4 lg:flex"
            >
              Усі 20 послуг і ціни
            </Link>
          </div>
          <div className="mt-6 grid border-t border-ink lg:grid-cols-2 lg:gap-x-12">
            {popularServices.map((s) => (
              <LinkCard
                key={s.slug}
                href={bookingUrl({ services: [s.slug] })}
                title={s.name}
                meta={`≈ ${s.durationLabel}`}
                aside={formatUAH(s.priceUah, { from: s.from })}
              />
            ))}
          </div>
          <p className="mt-6 max-w-[68ch] text-sm text-ink-muted">
            Ціна роботи, запчастини окремо. Гарантія на&nbsp;роботу 6&nbsp;місяців. Якщо знайдемо ще
            несправність, спершу погодимо ремонт і ціну телефоном.
          </p>
          <Link
            href="/services"
            className="mt-4 flex min-h-12 items-center font-semibold underline underline-offset-4 lg:hidden"
          >
            Усі 20 послуг і ціни
          </Link>
        </section>

        {/* Симптоми: запис на безкоштовний огляд з описом проблеми. Жовте — лише смуги-розмітка, як у цеху. */}
        <section className="border-y-8 border-accent bg-surface">
          <div className="mx-auto grid max-w-page gap-6 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-12 lg:py-16 xl:px-0">
            <div className="flex flex-col gap-2 lg:col-span-4">
              <h2 className="text-2xl font-bold lg:text-[2rem] lg:leading-tight">
                Не знаєте, що зламалось?
              </h2>
              <p className="text-lg">
                Оберіть, що відбувається з авто. Запишемо на безкоштовний огляд, і&nbsp;майстер
                назве причину й ціну до&nbsp;початку робіт.
              </p>
            </div>
            <div className="flex flex-col gap-6 lg:col-span-7 lg:col-start-6">
              <ul className="flex flex-wrap gap-2">
                {symptoms.map((s) => (
                  <li key={s.code}>
                    <Link
                      href={bookingUrl({ services: ['diagnostics-general'], symptom: s.code })}
                      className="inline-flex min-h-12 items-center gap-2 rounded-md border-2 border-ink px-4 font-semibold hover:bg-ink hover:text-accent"
                    >
                      {s.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <a
                href={contactPhone.href}
                className="flex min-h-12 items-center gap-2 self-start text-lg font-semibold"
              >
                <Phone aria-hidden className="size-5" />
                Або подзвоніть: {contactPhone.display}
              </a>
            </div>
          </div>
        </section>

        {/* Філії: таблиця-список, не картки. */}
        <section className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:px-12 lg:py-24 xl:px-0">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="text-2xl font-bold lg:text-[2rem]">Філії</h2>
            <Link
              href="/branches"
              className="hidden min-h-12 items-center gap-2 font-semibold underline underline-offset-4 lg:flex"
            >
              Філії на карті
            </Link>
          </div>
          <HomeBranches />
          <Link
            href="/branches"
            className="mt-4 flex min-h-12 items-center font-semibold underline underline-offset-4 lg:hidden"
          >
            Філії на карті
          </Link>
        </section>
      </main>
      <SiteFooter branchesErrorFallback="phone" />
    </HydrationBoundary>
  );
}
