import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**'] },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
      // Іконки — лише з набору компонентів, не емодзі в розмітці (docs/design.md).
      'react/jsx-no-literals': 'off',
    },
  },
];

export default config;
