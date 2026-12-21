import Link from 'next/link';
import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { cn } from '@/lib/cn';
import { bookingUrl, branches } from '@/lib/site';

/** Підвал: запис і прямі телефони філій зі статусом на зараз, без повтору повних адрес і графіків. */
export function SiteFooter() {
  return (
    <footer className="on-dark bg-ink text-paper">
      <div className="mx-auto grid max-w-page gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:px-12 lg:py-16 xl:px-0">
        <div className="flex flex-col items-start gap-6 lg:col-span-4">
          <Logo />
          <Button asChild size="lg">
            <Link href={bookingUrl({})}>Записатися на ремонт</Link>
          </Button>
        </div>
        <ul className="grid gap-4 sm:grid-cols-3 lg:col-span-7 lg:col-start-6">
          {branches.map((b) => (
            <li key={b.slug} className="flex flex-col gap-1">
              <span className="font-semibold">{b.name}</span>
              <span className="flex items-center gap-2 text-sm text-paper/75">
                <span
                  aria-hidden
                  className={cn('size-2 rounded-full', b.isOpenNow ? 'bg-accent' : 'bg-paper/40')}
                />
                {b.todayLabel}
              </span>
              <a
                href={b.phone.href}
                className="flex min-h-12 items-center gap-2 font-semibold whitespace-nowrap tabular"
              >
                <Phone aria-hidden className="size-4" />
                {b.phone.display}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2 border-t border-paper/15 pt-6 text-sm text-paper/75 lg:col-span-12 lg:flex-row lg:items-center lg:justify-between">
          <span className="flex min-h-12 items-center">© 2026 AutoHex</span>
          <Link
            href="/privacy"
            className="flex min-h-12 items-center underline-offset-4 hover:underline"
          >
            Політика конфіденційності
          </Link>
        </div>
      </div>
    </footer>
  );
}
