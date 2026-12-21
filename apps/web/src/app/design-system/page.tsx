import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LinkCard } from '@/components/ui/link-card';
import { Logo, LogoMark } from '@/components/ui/logo';
import { TextField } from '@/components/ui/text-field';
import { formatUAH } from '@/lib/format';
import { StatesDemo } from './states-demo';

export const metadata: Metadata = { title: 'Дизайн-система', robots: { index: false } };

const colors = [
  ['ink', 'bg-ink', 'Текст, темні поверхні'],
  ['ink-muted', 'bg-ink-muted', 'Другорядний текст'],
  ['paper', 'bg-paper', 'Тло сторінки'],
  ['surface', 'bg-surface', 'Поля, рядки'],
  ['line', 'bg-line', 'Рамки'],
  ['line-strong', 'bg-line-strong', 'Рамка поля, hover рядка'],
  ['accent', 'bg-accent', 'Єдиний акцент'],
  ['accent-hover', 'bg-accent-hover', 'Hover акцентної кнопки'],
  ['danger', 'bg-danger', 'Лише помилки'],
  ['success', 'bg-success', 'Лише успіх'],
  ['info', 'bg-info', 'Статус «В роботі»'],
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-6 border-t border-line py-12">
      <h2 className="text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-page px-4 pb-16 sm:px-6 lg:px-12 xl:px-0">
        <div className="py-12">
          <p className="text-ink-muted">Вітрина дизайн-проби · docs/design.md</p>
          <h1 className="mt-2 text-[1.75rem] font-bold lg:text-[2.5rem]">Дизайн-система AutoHex</h1>
        </div>

        <Section title="Кирилиця">
          <p data-testid="cyrillic-onest" className="text-2xl">
            Onest: Ґанок, їжак, Євген, ім’я — {formatUAH(1200)}
          </p>
          <p data-testid="cyrillic-unbounded" className="font-display text-2xl font-semibold">
            Unbounded: Ґанок, їжак, Євген, ім’я
          </p>
        </Section>

        <Section title="Логотип">
          <div className="flex flex-wrap items-center gap-8">
            <Logo />
            <span className="on-dark rounded-md bg-ink p-4 text-paper">
              <Logo />
            </span>
            <LogoMark className="size-12" />
          </div>
        </Section>

        <Section title="Кольори">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {colors.map(([name, cls, use]) => (
              <li key={name} className="flex flex-col gap-2">
                <span className={`h-16 rounded-md border border-line ${cls}`} />
                <span className="font-semibold">{name}</span>
                <span className="text-sm text-ink-muted">{use}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Кнопки">
          <div className="flex flex-wrap gap-4">
            <Button>Записатися</Button>
            <Button variant="dark">Записатися сюди</Button>
            <Button variant="secondary">Маршрут</Button>
            <Button variant="ghost">Скинути фільтри</Button>
            <Button disabled>Далі</Button>
          </div>
          <div className="flex flex-wrap gap-4">
            <Button size="lg">
              Записатися на ремонт
              <ArrowRight aria-hidden className="size-5" />
            </Button>
            <Button size="lg" variant="secondary">
              Ціни на послуги
            </Button>
          </div>
          <div className="on-dark rounded-lg bg-ink p-6">
            <Button size="lg" variant="secondary-on-dark">
              Ціни на послуги
            </Button>
          </div>
        </Section>

        <Section title="Поля">
          <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
            <TextField label="Ім’я" placeholder="Олена" autoComplete="given-name" />
            <TextField
              label="Телефон"
              prefix="+380"
              inputMode="tel"
              placeholder="67 123 45 67"
              hint="Адміністратор передзвонить для підтвердження"
            />
            <TextField label="Модель" defaultValue="" error="Вкажіть модель авто" />
            <TextField label="Держномер" optional placeholder="AA 1234 BB" />
          </div>
        </Section>

        <Section title="Блоки і рядки-посилання">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h3 className="text-lg font-semibold">AutoHex Оболонь</h3>
              <p className="mt-2 text-ink-muted">просп. Степана Бандери, 15 · пн–сб 08:00–19:00</p>
              <p className="mt-4 text-sm">Статичний блок: без hover і без заливки акцентом.</p>
            </Card>
            <div className="border-t border-line">
              <LinkCard
                href="/booking?service=wheel-alignment-3d"
                title="Розвал-сходження 3D"
                meta="≈ 45 хв"
                aside={formatUAH(900)}
              />
              <LinkCard
                href="/booking?service=oil-change"
                title="Заміна моторної оливи і фільтра"
                meta="≈ 30 хв"
                aside={formatUAH(450, { from: true })}
              />
            </div>
          </div>
        </Section>

        <Section title="Стани">
          <StatesDemo />
        </Section>

        <Section title="Навігація">
          <p className="text-ink-muted">
            Шапка вгорі сторінки. На мобільному — кнопка меню 48×48, меню на весь екран (Radix
            Dialog).
          </p>
          <Link
            href="/"
            className="flex min-h-12 items-center font-semibold underline underline-offset-4"
          >
            На головну
          </Link>
        </Section>
      </main>
      <SiteFooter />
    </>
  );
}
