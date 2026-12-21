import Link from 'next/link';
import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { contactPhone } from '@/lib/site';
import { MobileMenu } from './mobile-menu';
import { mainNav } from './nav';
import { NavLink } from './nav-link';

/**
 * Шапка сайту. `bookingCta={false}` — без жовтої «Записатися» (D-315): у майстрі /booking і на сторінці
 * успіху клієнт уже записується, а друга жовта кнопка поруч із «Далі» змагалася б з нею і скидала б вибір.
 */
export function SiteHeader({ bookingCta = true }: { bookingCta?: boolean } = {}) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper">
      <div className="mx-auto flex h-16 max-w-page items-center gap-4 px-4 sm:px-6 lg:h-20 lg:px-12 xl:px-0">
        <Link href="/" aria-label="AutoHex — на головну" className="flex min-h-12 items-center">
          <Logo />
        </Link>

        <nav aria-label="Основна навігація" className="ml-8 hidden gap-2 lg:flex">
          {mainNav.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              className="flex min-h-12 items-center px-2 font-medium underline-offset-4 hover:underline"
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:gap-6">
          <a
            href={contactPhone.href}
            className="hidden min-h-12 items-center gap-2 font-semibold lg:flex"
          >
            <Phone aria-hidden className="size-5" />
            {contactPhone.display}
          </a>
          {bookingCta && (
            <Button asChild size="md" className="px-4">
              <Link href="/booking">Записатися</Link>
            </Button>
          )}
          <div className="lg:hidden">
            <MobileMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
