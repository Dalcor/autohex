import Link from 'next/link';
import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { contactPhone } from '@/lib/site';
import { MobileMenu } from './mobile-menu';
import { HeaderNav } from './header-nav';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper">
      <div className="mx-auto flex h-16 max-w-page items-center gap-4 px-4 sm:px-6 lg:h-20 lg:px-12 xl:px-0">
        <Link href="/" aria-label="AutoHex — на головну" className="flex min-h-12 items-center">
          <Logo />
        </Link>

        <HeaderNav />

        <div className="ml-auto flex items-center gap-2 lg:gap-6">
          <a
            href={contactPhone.href}
            className="hidden min-h-12 items-center gap-2 font-semibold lg:flex"
          >
            <Phone aria-hidden className="size-5" />
            {contactPhone.display}
          </a>
          <Button asChild size="md" className="px-4">
            <Link href="/booking">Записатися</Link>
          </Button>
          <div className="lg:hidden">
            <MobileMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
