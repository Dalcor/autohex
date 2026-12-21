'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/**
 * Пункт навігації: на своїй сторінці — `aria-current="page"` і постійне підкреслення 2 px ink,
 * щоб було видно, де ви зараз. Решту пропсів (onClick, ref від Dialog.Close asChild) передає в Link.
 */
export function NavLink({
  href,
  className,
  ...props
}: ComponentProps<typeof Link> & { href: string }) {
  const current = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={cn(
        className,
        current && 'underline decoration-ink decoration-2 underline-offset-4',
      )}
      {...props}
    />
  );
}
