import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';

/**
 * Каркас /branches: заголовок і вступ однакові для сторінки й для loading.tsx (скелетон за структурою).
 * У loading.tsx — без підвалу: підвал теж читає філії, і його запит, створений раніше за HydrationBoundary,
 * не дав би підхопити дані з сервера під час SSR (сторінка рендерилась би скелетоном).
 */
export function BranchesPageShell({
  children,
  footer = true,
}: {
  children: ReactNode;
  footer?: boolean;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-page flex-1 px-4 py-12 sm:px-6 lg:px-12 lg:py-16 xl:px-0">
        <div className="flex max-w-2xl flex-col gap-4">
          <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">Філії в Києві</h1>
          <p className="max-w-[68ch] text-lg">
            Адреси, графік роботи і прямі телефони філій. Адміністратор підкаже вільний час і ціну
            роботи.
          </p>
        </div>
        <div className="mt-8 lg:mt-12">{children}</div>
      </main>
      {footer && <SiteFooter branchesErrorFallback="phone" />}
    </>
  );
}
