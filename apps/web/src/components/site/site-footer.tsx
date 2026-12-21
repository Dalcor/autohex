import Link from 'next/link';
import { Logo } from '@/components/ui/logo';
import { branches, contactPhone } from '@/lib/site';

export function SiteFooter() {
  return (
    <footer className="bg-ink text-paper">
      <div className="mx-auto grid max-w-page gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-12 lg:py-16 xl:px-0">
        <div className="flex flex-col gap-4 lg:col-span-4">
          <Logo />
          <p className="max-w-xs text-paper/75">
            Ремонт і обслуговування легкових авто в Києві. Ціни на роботу — на сайті, до приїзду.
          </p>
          <a
            href={contactPhone.href}
            className="flex min-h-12 items-center text-xl font-semibold tabular"
          >
            {contactPhone.display}
          </a>
        </div>
        <ul className="flex flex-col gap-6 lg:col-span-6 lg:col-start-6">
          {branches.map((b) => (
            <li key={b.slug} className="flex flex-col gap-1">
              <span className="font-semibold">AutoHex {b.name}</span>
              <span className="text-paper/75">
                {b.address} · {b.hours}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2 border-t border-paper/15 pt-6 text-sm text-paper/75 lg:col-span-12 lg:flex-row lg:justify-between">
          <span>© 2026 AutoHex</span>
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
