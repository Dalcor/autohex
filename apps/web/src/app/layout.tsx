import type { Metadata, Viewport } from 'next';
import { Onest, Unbounded } from 'next/font/google';
import type { ReactNode } from 'react';
import { QueryProvider } from '@/components/providers/query-provider';
import { resolveSiteUrl } from '@/lib/site-url';
import './globals.css';

// Обидва шрифти — з кирилицею (D-016). Unbounded — лише логотип і H1 героя.
const onest = Onest({ subsets: ['cyrillic', 'latin'], variable: '--font-onest', display: 'swap' });
const unbounded = Unbounded({
  subsets: ['cyrillic', 'latin'],
  weight: ['600'],
  variable: '--font-unbounded',
  display: 'swap',
});

const SITE_TITLE = 'AutoHex — ремонт авто в Києві з ціною до приїзду';
const SITE_DESCRIPTION =
  'СТО AutoHex на Оболоні, Позняках і Теремках. Ціни на роботу на сайті, онлайн-запис на вільний час.';

/**
 * Прев’ю посилань у месенджерах і соцмережах — одне на всі сторінки (D-722, docs/image-prompts.md, og-default).
 * title/description в openGraph і twitter не задаємо: Next бере їх із title/description кожної сторінки.
 */
const OG_IMAGE = {
  // JPEG, а не WebP: Viber і частина WhatsApp не показують WebP у прев’ю (D-724).
  url: '/images/og/default.jpg',
  width: 1200,
  height: 630,
  type: 'image/jpeg',
  alt: 'Майстерня AutoHex: майстер працює під авто на підйомнику',
};

export const metadata: Metadata = {
  // Абсолютні адреси og:image і twitter:image будуються від адреси сайту (D-722).
  metadataBase: resolveSiteUrl(),
  title: { default: SITE_TITLE, template: '%s · AutoHex' },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: 'website',
    locale: 'uk_UA',
    siteName: 'AutoHex',
    images: [OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    images: [OG_IMAGE],
  },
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
