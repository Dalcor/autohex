'use client';

import { useEffect } from 'react';
import { PageError } from '@/components/site/page-error';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';

/** Межа помилок сторінок: шапка й підвал лишаються, щоб клієнт міг піти далі або подзвонити. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <SiteHeader />
      <PageError onRetry={retry} />
      <SiteFooter />
    </>
  );
}
