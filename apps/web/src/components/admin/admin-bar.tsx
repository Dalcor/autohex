import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/ui/logo';

const container = 'mx-auto max-w-page px-4 sm:px-6 lg:px-12 xl:px-0';

/** «На сайт» у темній шапці: вихід з адмінки на публічний сайт без виходу з облікового запису. */
export function ToSiteLink() {
  return (
    <Link
      href="/"
      className="flex min-h-12 items-center px-2 font-semibold underline-offset-4 hover:underline"
    >
      На сайт
    </Link>
  );
}

/**
 * Темна смуга адмінки: відрізняє робоче місце адміністратора від світлого публічного сайту з першого погляду.
 * `nav` — розділи в одному рядку з лого (від 1024 px); `actions` — праворуч (ім’я і «Вийти» або «На сайт»);
 * `mobileRow` — другий рядок лише на мобільному (хто увійшов, розділи, коли їх більше одного).
 */
export function AdminBar({
  actions,
  nav,
  mobileRow,
}: {
  actions?: ReactNode;
  nav?: ReactNode;
  mobileRow?: ReactNode;
}) {
  return (
    <header className="on-dark border-b border-ink bg-ink text-paper">
      <div className={`${container} flex items-center gap-x-4 lg:gap-x-8`}>
        <Link href="/admin" className="flex min-h-16 items-center gap-4">
          {/* Без aria-label: доступне ім’я — видимий текст «AutoHex Адмінка» (WCAG 2.5.3), пробіл — справжній. */}
          <Logo /> <span className="text-base font-semibold text-paper/80">Адмінка</span>
        </Link>
        {nav && <div className="hidden lg:block">{nav}</div>}
        {actions && <div className="ml-auto flex items-center gap-4">{actions}</div>}
      </div>
      {mobileRow && (
        <div className="border-t border-paper/20 lg:hidden">
          <div className={container}>{mobileRow}</div>
        </div>
      )}
    </header>
  );
}
