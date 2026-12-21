import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, MapPin, Phone } from 'lucide-react';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { Button } from '@/components/ui/button';
import { LinkCard } from '@/components/ui/link-card';
import { formatUAH } from '@/lib/format';
import { branches, contactPhone, popularServices, routeUrl } from '@/lib/site';
import { cn } from '@/lib/cn';

const facts = [
  { value: '2 год', label: 'до найближчого вільного часу в будній день' },
  { value: '6 міс.', label: 'гарантії на виконану роботу' },
  { value: '3 СТО', label: 'на Оболоні, Позняках і Теремках' },
  { value: '20:00', label: 'до цієї години щодня працюють Позняки' },
];

const steps = [
  {
    title: 'Оберіть філію і послуги',
    text: 'Ціна роботи видна одразу. Не знаєте, що зламалось, — оберіть безкоштовний огляд.',
  },
  { title: 'Виберіть вільний час', text: 'Показуємо лише справді вільні слоти на 30 днів уперед.' },
  {
    title: 'Залиште телефон',
    text: 'Без реєстрації і паролів. Імені, телефона й марки авто досить.',
  },
  {
    title: 'Адміністратор передзвонить',
    text: 'Протягом 30 хвилин у робочий час — підтвердить запис і відповість на питання.',
  },
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* Герой: темний, текст + фото. Кнопка запису — у першому екрані на 360 px. */}
        <section className="bg-ink text-paper">
          <div className="mx-auto grid max-w-page gap-8 px-4 pt-8 pb-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-6 lg:px-12 lg:py-24 xl:px-0">
            <div className="flex flex-col gap-6 lg:col-span-7">
              <p className="text-base font-medium text-paper/75">
                Київ · Оболонь · Позняки · Теремки
              </p>
              <h1 className="font-display text-display font-semibold lg:text-display-lg">
                Ремонт авто з&nbsp;ціною до&nbsp;приїзду
              </h1>
              <p className="max-w-xl text-lg text-paper/85 lg:text-xl">
                Оберіть послугу і вільний час — адміністратор підтвердить запис дзвінком протягом
                30&nbsp;хвилин. Платите за роботу стільки, скільки написано на сайті.
              </p>
              <div className="flex flex-col gap-4 sm:flex-row">
                <Button asChild size="lg">
                  <Link href="/booking">
                    Записатися на ремонт
                    <ArrowRight aria-hidden className="size-5" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="secondary-on-dark">
                  <Link href="/services">Ціни на послуги</Link>
                </Button>
              </div>
            </div>
            <div className="lg:col-span-5">
              <Image
                src="/images/placeholders/hero-workshop.webp"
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

        {/* Смуга фактів: великі цифри, без карток та іконок. */}
        <section aria-label="Коротко про AutoHex" className="border-b border-line">
          <dl className="mx-auto grid max-w-page grid-cols-2 px-4 sm:px-6 lg:grid-cols-4 lg:px-12 xl:px-0">
            {facts.map((f, i) => (
              <div
                key={f.value}
                className={cn(
                  'flex flex-col gap-1 py-6 lg:py-8',
                  i % 2 === 1 && 'border-l border-line pl-4',
                  i >= 2 && 'border-t border-line lg:border-t-0',
                  i > 0 && 'lg:border-l lg:pl-6',
                )}
              >
                <dt className="text-3xl font-bold tabular lg:text-4xl">{f.value}</dt>
                <dd className="text-sm text-ink-muted lg:text-base">{f.label}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Прайс: щільний список з вирівняними цінами. */}
        <section className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:grid lg:grid-cols-12 lg:gap-6 lg:px-12 lg:py-24 xl:px-0">
          <div className="flex flex-col gap-4 lg:col-span-4">
            <h2 className="text-2xl font-bold lg:text-[2rem] lg:leading-tight">Ціни на роботу</h2>
            <p className="text-ink-muted">
              Ціна — за роботу майстра. Запчастини купуємо за чеком або ставимо ваші.
            </p>
            <Link
              href="/services"
              className="flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4"
            >
              Усі 20 послуг і ціни
              <ArrowRight aria-hidden className="size-5" />
            </Link>
          </div>
          <div className="mt-6 border-t border-line lg:col-span-7 lg:col-start-6 lg:mt-0">
            {popularServices.map((s) => (
              <LinkCard
                key={s.slug}
                href={`/booking?service=${s.slug}`}
                title={s.name}
                meta={`≈ ${s.durationLabel}`}
                aside={formatUAH(s.priceUah, { from: s.from })}
              />
            ))}
          </div>
        </section>

        {/* Як проходить запис: нумерований список на paper-тлі з surface-смугою. */}
        <section id="how" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:px-12 lg:py-16 xl:px-0">
            <h2 className="text-2xl font-bold lg:text-[2rem]">Як проходить запис</h2>
            <ol className="mt-8 grid gap-8 lg:grid-cols-4 lg:gap-6">
              {steps.map((s, i) => (
                <li
                  key={s.title}
                  className="flex gap-4 lg:flex-col lg:gap-3 lg:border-t-2 lg:border-ink lg:pt-4"
                >
                  <span className="text-xl font-bold tabular text-ink-muted lg:text-2xl">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-lg font-semibold">{s.title}</h3>
                    <p className="text-ink-muted">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Філії: таблиця-список, не картки. */}
        <section className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:px-12 lg:py-24 xl:px-0">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="text-2xl font-bold lg:text-[2rem]">Філії</h2>
            <Link
              href="/branches"
              className="flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4"
            >
              Філії на карті
              <ArrowRight aria-hidden className="size-5" />
            </Link>
          </div>
          <ul className="mt-6 border-t border-ink">
            {branches.map((b) => (
              <li
                key={b.slug}
                className="grid gap-3 border-b border-line py-6 lg:grid-cols-12 lg:items-center lg:gap-6"
              >
                <div className="lg:col-span-3">
                  <h3 className="text-xl font-bold">{b.name}</h3>
                  <p className="mt-1 flex items-center gap-2 text-sm font-medium">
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
                  className="flex min-h-12 items-center gap-2 font-semibold tabular lg:col-span-2"
                >
                  <Phone aria-hidden className="size-5 text-ink-muted" />
                  {b.phone.display}
                </a>
                <div className="flex gap-2 lg:col-span-3 lg:justify-end">
                  <Button asChild variant="dark" className="flex-1 lg:flex-none">
                    <Link href={`/booking?branch=${b.slug}`}>Записатися сюди</Link>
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
        </section>

        {/* CTA-смуга: єдиний великий жовтий блок на сторінці. */}
        <section className="on-accent bg-accent">
          <div className="mx-auto flex max-w-page flex-col gap-6 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-12 lg:py-16 xl:px-0">
            <div className="flex max-w-2xl flex-col gap-2">
              <h2 className="text-2xl font-bold lg:text-[2rem] lg:leading-tight">
                Не знаєте, що зламалось?
              </h2>
              <p className="text-lg">
                Запишіться на безкоштовний огляд: майстер знайде причину і скаже ціну до початку
                робіт.
              </p>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Button asChild size="lg" variant="dark">
                <Link href="/booking?service=diagnostics-general">Записатися на огляд</Link>
              </Button>
              <a
                href={contactPhone.href}
                className="flex min-h-12 items-center justify-center gap-2 text-lg font-semibold tabular"
              >
                <Phone aria-hidden className="size-5" />
                {contactPhone.display}
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
