import type { NextConfig } from 'next';

/**
 * Куди проксіювати `/api/*` (один origin для браузера, D-004). Береться під час `next build`
 * і `next dev`; для паралельних worktree — API_PORT (D-030).
 */
const apiUrl = (process.env.API_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`).replace(
  /\/+$/,
  '',
);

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
