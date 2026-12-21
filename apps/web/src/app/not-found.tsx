import type { Metadata } from 'next';
import Link from 'next/link';
import { PageNotice } from '@/components/site/page-notice';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Сторінки немає' };

/** 404 для будь-якої неіснуючої адреси (AC-M0-04). Next віддає статус 404 сам. */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <PageNotice
        title="Такої сторінки немає"
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/booking">Записатися на ремонт</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/">На головну</Link>
            </Button>
          </>
        }
      >
        <p>Можливо, посилання застаріло або в адресі помилка. Ціни й вільний час є на головній.</p>
      </PageNotice>
      <SiteFooter />
    </>
  );
}
