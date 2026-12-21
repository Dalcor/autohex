import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/ui/logo';

/**
 * Темна смуга адмінки: відрізняє робоче місце адміністратора від світлого публічного сайту з першого погляду.
 * `actions` — праворуч (ім’я і «Вийти» або «На сайт»), `nav` — розділи адмінки (на мобільному — другим рядком).
 */
export function AdminBar({ actions, nav }: { actions?: ReactNode; nav?: ReactNode }) {
  return (
    <header className="on-dark border-b border-ink bg-ink text-paper">
      <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-4 lg:gap-x-8 px-4 sm:px-6 lg:flex-nowrap lg:px-12 xl:px-0">
        <Link
          href="/admin"
          aria-label="AutoHex Адмінка — на головну адмінки"
          className="flex min-h-16 items-center gap-4"
        >
          <Logo />
          <span className="text-base font-semibold text-paper/80">Адмінка</span>
        </Link>
        {nav && (
          <div className="order-last w-full border-t border-paper/20 lg:order-none lg:w-auto lg:border-0">
            {nav}
          </div>
        )}
        {actions && <div className="ml-auto flex items-center gap-4">{actions}</div>}
      </div>
    </header>
  );
}
