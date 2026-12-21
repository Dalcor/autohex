import type { NextConfig } from 'next';
import { resolveApiUrl } from './src/lib/api-url';

/** Куди проксіювати `/api/*` (один origin для браузера, D-004). Береться під час `next build` і `next dev`. */
const apiUrl = resolveApiUrl();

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
