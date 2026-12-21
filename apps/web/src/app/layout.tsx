import type { Metadata, Viewport } from 'next';
import { Onest, Unbounded } from 'next/font/google';
import type { ReactNode } from 'react';
import { QueryProvider } from '@/components/providers/query-provider';
import './globals.css';

// Обидва шрифти — з кирилицею (D-016). Unbounded — лише логотип і H1 героя.
const onest = Onest({ subsets: ['cyrillic', 'latin'], variable: '--font-onest', display: 'swap' });
const unbounded = Unbounded({
  subsets: ['cyrillic', 'latin'],
  weight: ['600'],
  variable: '--font-unbounded',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'AutoHex — ремонт авто в Києві з ціною до приїзду', template: '%s · AutoHex' },
  description:
    'СТО AutoHex на Оболоні, Позняках і Теремках. Ціни на роботу на сайті, онлайн-запис на вільний час.',
};

export const viewport: Viewport = { themeColor: '#16181b' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk" className={`${onest.variable} ${unbounded.variable}`}>
      <body className="flex min-h-dvh flex-col antialiased">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
