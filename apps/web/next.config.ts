import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@autohex/contracts'],
  // Індикатор dev-режиму перекриває контент на скріншотах для design-reviewer.
  devIndicators: false,
  images: {
    // Правило проєкту: лише WebP (docs/design.md → «Зображення»).
    formats: ['image/webp'],
  },
};

export default nextConfig;
