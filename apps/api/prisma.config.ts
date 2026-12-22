import { defineConfig } from 'prisma/config';

try {
  process.loadEnvFile('.env');
} catch {
  // .env необов'язковий: у CI і на Render змінні приходять з оточення.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: {
    // Заглушка потрібна лише для `prisma generate` без БД (CI, typecheck).
    url: process.env.DATABASE_URL ?? 'postgresql://autohex:autohex@localhost:5432/autohex',
  },
});
