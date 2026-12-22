import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC потрібен, щоб зберегти метадані декораторів NestJS (DI) у тестах.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    environment: 'node',
  },
});
