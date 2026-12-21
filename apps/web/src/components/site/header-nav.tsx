'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { mainNav } from './nav';

/**
 * Навігація шапки на ≥1024. Поточний розділ — `aria-current="page"` і постійне підкреслення 2 px ink
 * (не жовте: акцент на екрані один — кнопка запису).
 */
export function HeaderNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Основна навігація" className="ml-8 hidden gap-2 lg:flex">
      {mainNav.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={pathname === item.href ? 'page' : undefined}
          className="flex min-h-12 items-center px-2 font-medium underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline aria-[current=page]:decoration-2"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
