import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { bookingUrl } from '@/lib/site';
import { FooterBranches, type FooterBranchesFallback } from './footer-branches';

/** Підвал: запис і прямі телефони філій зі статусом на зараз, без повтору повних адрес і графіків. */
export function SiteFooter({
  branchesErrorFallback,
  quietBooking = false,
}: {
  /** Що показати замість телефонів філій, якщо GET /branches не вдався (див. FooterBranches). */
  branchesErrorFallback?: FooterBranchesFallback;
  /** Контурна «Записатися на ремонт» замість жовтої: на сторінці вже є свій жовтий акцент (D-315). */
  quietBooking?: boolean;
} = {}) {
  return (
    <footer className="on-dark bg-ink text-paper">
      <div className="mx-auto grid max-w-page gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:px-12 lg:py-16 xl:px-0">
        <div className="flex flex-col items-start gap-6 lg:col-span-4">
          <Logo />
          <Button
            asChild
            size="lg"
            variant={quietBooking ? 'secondary-on-dark' : 'primary'}
            className="w-full sm:w-auto"
          >
            <Link href={bookingUrl({})}>Записатися на ремонт</Link>
          </Button>
        </div>
        <FooterBranches errorFallback={branchesErrorFallback} />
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
