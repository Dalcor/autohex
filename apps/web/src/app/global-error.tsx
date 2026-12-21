'use client';

import { useEffect } from 'react';
import { PageError } from '@/components/site/page-error';
import './globals.css';

/**
 * Помилка в самому макеті (рідкісно). Має власні <html>/<body>; шрифти Onest тут недоступні,
 * тому показуємо лише текст і дії без шапки.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="uk">
      <body className="min-h-dvh antialiased">
        <PageError onRetry={retry} />
      </body>
    </html>
  );
}
