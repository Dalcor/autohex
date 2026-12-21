'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { PageNotice } from './page-notice';

/** Сторінка не відрендерилась: людський текст і повтор; технічні деталі — лише в консоль. */
export function PageError({ onRetry }: { onRetry: () => void }) {
  return (
    <PageNotice
      title="Сторінка не завантажилась"
      actions={
        <>
          <Button size="lg" onClick={onRetry}>
            Спробувати ще раз
          </Button>
          <Button asChild size="lg" variant="secondary">
            <Link href="/">На головну</Link>
          </Button>
        </>
      }
    >
      <p>Сервер не відповів. Спробуйте ще раз за хвилину або запишіться телефоном.</p>
    </PageNotice>
  );
}
