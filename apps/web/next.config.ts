import type { NextConfig } from 'next';
import { resolveApiUrl } from './src/lib/api-url';
import { resolveSiteUrl } from './src/lib/site-url';

/** Куди проксіювати `/api/*` (один origin для браузера, D-004). Береться під час `next build` і `next dev`. */
const apiUrl = resolveApiUrl();
// Перевірка адреси сайту для og:image вже під час збірки: на production Vercel без неї збірка падає з поясненням (D-722).
resolveSiteUrl();

const nextConfig: NextConfig = {
  transpilePackages: ['@autohex/contracts'],
  // Індикатор dev-режиму перекриває контент на скріншотах для design-reviewer.
  devIndicators: false,
  images: {
    // Правило проєкту: лише WebP (docs/design.md → «Зображення»).
    formats: ['image/webp'],
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/:path*` }];
  },
};

export default nextConfig;
