'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { Menu, Phone, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { contactPhone } from '@/lib/site';
import { mainNav } from './nav';

/** Мобільне меню на весь екран. Escape закриває і повертає фокус на кнопку (AC-M0-06). */
export function MobileMenu() {
  const pathname = usePathname();
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label="Відкрити меню"
          className="inline-flex size-12 items-center justify-center rounded-md text-ink hover:bg-ink/5"
        >
          <Menu aria-hidden className="size-6" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content className="fixed inset-0 z-50 flex flex-col bg-paper px-4 pb-6">
          <div className="flex h-16 items-center justify-between">
            <Dialog.Title asChild>
              <span>
                <Logo />
              </span>
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Закрити меню"
                className="inline-flex size-12 items-center justify-center rounded-md hover:bg-ink/5"
              >
                <X aria-hidden className="size-6" />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">Навігація сайтом AutoHex</Dialog.Description>
          <nav className="mt-4 flex flex-col">
            {mainNav.map((item) => (
              <Dialog.Close asChild key={item.href}>
                <Link
                  href={item.href}
                  aria-current={pathname === item.href ? 'page' : undefined}
                  className="flex min-h-14 items-center border-b border-line text-xl font-semibold underline-offset-8 aria-[current=page]:underline aria-[current=page]:decoration-2"
                >
                  {item.label}
                </Link>
              </Dialog.Close>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-4">
            <a
              href={contactPhone.href}
              className="flex min-h-12 items-center gap-2 text-lg font-semibold"
            >
              <Phone aria-hidden className="size-5" />
              {contactPhone.display}
            </a>
            <Button asChild size="lg">
              <Link href="/booking">Записатися на ремонт</Link>
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
