import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, MapPin, Phone } from 'lucide-react';
import { QuickBooking } from '@/components/home/quick-booking';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { Button } from '@/components/ui/button';
import { LinkCard } from '@/components/ui/link-card';
import { cn } from '@/lib/cn';
import { formatUAH } from '@/lib/format';
import {
  bookingUrl,
  branches,
  contactPhone,
  mapPointUrl,
  nearestSlots,
  pluralUk,
  popularServices,
  routeUrl,
  symptoms,
} from '@/lib/site';

function serviceBySlug(slug: string) {
  const s = popularServices.find((x) => x.slug === slug);
  if (!s) throw new Error(`Немає послуги ${slug} у демо-даних`);
  return s;
}

const heroPrices = { brakes: serviceBySlug('brake-pads-front'), oil: serviceBySlug('oil-change') };

const slotFor = (branchSlug: string) => nearestSlots.find((s) => s.branchSlug === branchSlug);

/** «12:30» для сьогодні, «завтра 08:00» для інших днів. */
function slotButtonLabel(s: { label: string }): string {
  const [day, time] = s.label.split(', ');
  return day === 'сьогодні' ? (time ?? s.label) : `${day} ${time ?? ''}`.trim();
}

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* Герой: кнопка запису в першому екрані на 360 px + найближчий вільний час по філіях. */}
        <section className="on-dark bg-ink text-paper">
          <div className="mx-auto grid max-w-page gap-8 px-4 pt-8 pb-12 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:px-12 lg:py-24 xl:px-0">
            <div className="flex flex-col gap-4 lg:col-span-7 lg:gap-6">
              <p className="flex flex-wrap items-center gap-x-2 text-base text-paper/85">
                <span className="inline-flex basis-full items-center gap-2 sm:basis-auto">
                  <MapPin aria-hidden className="size-4 shrink-0" />
                  {branches.length} {pluralUk(branches.length, ['філія', 'філії', 'філій'])} в
                  Києві:
                </span>
                {branches.map((b, i) => (
                  <span key={b.slug} className="inline-flex items-center gap-2">
                    {i > 0 && <span aria-hidden>·</span>}
                    <a
                      href={mapPointUrl(b.lat, b.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${b.name}: ${b.address} на карті`}
                      className="inline-flex min-h-12 items-center font-semibold text-paper underline decoration-paper/40 underline-offset-4 hover:decoration-paper"
                    >
                      {b.name}
                    </a>
                  </span>
                ))}
              </p>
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
          <ul className="mt-6 border-t border-ink">
            {branches.map((b) => (
              <li
                key={b.slug}
                className="grid gap-2 border-b border-line py-6 lg:grid-cols-12 lg:items-center lg:gap-6"
              >
                <div className="lg:col-span-3">
                  <h3 className="text-xl font-bold">{b.name}</h3>
                  <p className="mt-2 flex items-center gap-2 text-sm font-medium">
                    <span
                      aria-hidden
                      className={cn(
                        'size-2 rounded-full',
                        b.isOpenNow ? 'bg-success' : 'bg-ink-muted',
                      )}
                    />
                    {b.todayLabel}
                  </p>
                </div>
                <p className="flex items-start gap-2 lg:col-span-4">
                  <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-muted" />
                  <span>
                    {b.address}
                    <span className="block text-sm text-ink-muted">{b.hours}</span>
                  </span>
                </p>
                <a
                  href={b.phone.href}
                  className="flex min-h-12 items-center gap-2 font-semibold lg:col-span-2"
                >
                  <Phone aria-hidden className="size-5 text-ink-muted" />
                  {b.phone.display}
                </a>
                <div className="flex gap-2 lg:col-span-3 lg:justify-end">
                  <Button asChild variant="dark" className="flex-1 lg:flex-none">
                    <Link href={bookingUrl({ branch: b.slug, slot: slotFor(b.slug)?.startsAt })}>
                      {slotFor(b.slug)
                        ? `Записатися на ${slotButtonLabel(slotFor(b.slug)!)}`
                        : 'Записатися сюди'}
                    </Link>
                  </Button>
                  <Button asChild variant="secondary" className="flex-1 lg:flex-none">
                    <a href={routeUrl(b.lat, b.lng)} target="_blank" rel="noopener noreferrer">
                      Маршрут
                    </a>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <Link
            href="/branches"
            className="mt-4 flex min-h-12 items-center font-semibold underline underline-offset-4 lg:hidden"
          >
            Філії на карті
          </Link>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
