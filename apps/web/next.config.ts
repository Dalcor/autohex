import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@autohex/contracts'],
  images: {
    // Правило проєкту: лише WebP (docs/design.md → «Зображення»).
    formats: ['image/webp'],
  },
};

export default nextConfig;
