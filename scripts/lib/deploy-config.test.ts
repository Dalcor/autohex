import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Легка перевірка конфігів деплою (D-606): render.yaml і apps/web/vercel.json посилаються на скрипти,
 * файли й змінні, які справді є в репозиторії. Без парсера YAML — щоб не додавати залежність.
 */
const root = join(import.meta.dirname, '..', '..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const scriptsOf = (path: string): Record<string, string> =>
  (JSON.parse(read(path)) as { scripts: Record<string, string> }).scripts;

const render = read('render.yaml');
const vercel = JSON.parse(read('apps/web/vercel.json')) as Record<string, string>;
const apiScripts = scriptsOf('apps/api/package.json');

/** Значення ключа `key:` у YAML (однорядкове або згорнуте `>-`). */
function yamlValue(key: string): string {
  const lines = render.split('\n');
  const start = lines.findIndex((l) => l.trim().startsWith(`${key}:`));
  if (start === -1) return '';
  const inline = lines[start]!.split(`${key}:`)[1]!.trim();
  if (inline !== '>-') return inline;
  const indent = lines[start]!.search(/\S/);
  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '' || line.search(/\S/) <= indent) break;
    body.push(line.trim());
  }
  return body.join(' ');
}

describe('render.yaml', () => {
  const build = yamlValue('buildCommand');

  it('ставить devDependencies попри NODE_ENV=production', () => {
    expect(render).toMatch(/key: NODE_ENV\s+value: production/);
    expect(build).toMatch(/^npm ci --include=dev &&/);
  });

  it('збирає contracts до API і застосовує міграції існуючими скриптами', () => {
    const steps = build.split('&&').map((s) => s.trim());
    expect(steps.indexOf('npm run build -w @autohex/contracts')).toBeLessThan(
      steps.indexOf('npm run build -w @autohex/api'),
    );
    expect(steps).toContain('npm run db:deploy -w @autohex/api');
    expect(apiScripts['db:deploy']).toBe('prisma migrate deploy');
  });

  it('стартує той самий файл, що й `npm start` API', () => {
    expect(yamlValue('startCommand')).toBe('node apps/api/dist/main.js');
    expect(apiScripts.start).toBe('node dist/main.js');
  });

  it('health check — існуючий маршрут /health', () => {
    expect(yamlValue('healthCheckPath')).toBe('/health');
    expect(read('apps/api/src/health/health.controller.ts')).toContain("@Controller('health')");
  });

  it('секрети не мають значень у файлі', () => {
    for (const key of ['WEB_ORIGIN', 'RESEND_API_KEY', 'MAIL_FROM']) {
      expect(render).toMatch(new RegExp(`key: ${key}\\s+sync: false`));
    }
    expect(render).toMatch(/key: SESSION_SECRET\s+generateValue: true/);
    expect(render).toMatch(/key: DATABASE_URL\s+fromDatabase:/);
  });

  it('пошта в production справжня, інших провайдерів і mock наперед немає (D-607)', () => {
    expect(render).toMatch(/key: MAIL_PROVIDER\s+value: real/);
    expect(render).not.toMatch(/value: mock/);
    const providers = [...render.matchAll(/- key: ([A-Z_]+_PROVIDER)/g)].map((m) => m[1]);
    expect(providers).toEqual(['MAIL_PROVIDER']);
  });

  it('ADMIN_*, API_PORT і WEB_PORT не задаються в Environment API', () => {
    expect(render).not.toMatch(/- key: (ADMIN_[A-Z]+|API_PORT|WEB_PORT)\b/);
  });

  it('збірку перезапускають і спільні корені: tsconfig.base.json, .nvmrc', () => {
    expect(render).toMatch(/- tsconfig\.base\.json/);
    expect(render).toMatch(/- \.nvmrc/);
  });

  it('кожна змінна з render.yaml описана в apps/api/.env.example', () => {
    const example = read('apps/api/.env.example');
    const keys = [...render.matchAll(/- key: ([A-Z_]+)/g)].map((m) => m[1]!);
    const platform = new Set(['NODE_VERSION', 'NODE_ENV']);
    for (const key of keys.filter((k) => !platform.has(k))) {
      expect(example, key).toMatch(new RegExp(`^#? ?${key}=`, 'm'));
    }
  });
});

describe('apps/web/vercel.json', () => {
  it('ставить залежності й збирає з кореня монорепо, contracts — перед сайтом', () => {
    expect(vercel.installCommand).toBe('cd ../.. && npm ci --include=dev');
    expect(vercel.buildCommand).toBe(
      'cd ../.. && npm run build -w @autohex/contracts && npm run build -w @autohex/web',
    );
    expect(vercel.framework).toBe('nextjs');
  });

  it('ignoreCommand пропускає збірку, лише якщо не змінилися web, contracts і спільні корені', () => {
    for (const path of [
      ' . ',
      '../../packages/contracts',
      '../../package-lock.json',
      '../../tsconfig.base.json',
      '../../.nvmrc',
    ]) {
      expect(`${vercel.ignoreCommand} `, path).toContain(path);
    }
  });
});
