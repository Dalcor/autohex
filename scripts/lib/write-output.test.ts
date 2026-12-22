import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import { writeOutput } from './write-output';

const dir = mkdtempSync(path.join(tmpdir(), 'autohex-write-output-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Сире «фото» з шумом, щоб кодек не стиснув його до кількох байтів. */
async function rawSource(): Promise<string> {
  const w = 800;
  const h = 600;
  const pixels = Buffer.alloc(w * h * 3);
  for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 2654435761) % 251;
  const file = path.join(dir, 'raw.png');
  await sharp(pixels, { raw: { width: w, height: h, channels: 3 } })
    .png()
    .toFile(file);
  return file;
}

describe('writeOutput', () => {
  it.each([
    ['WebP', 'out/branch.webp', 'webp'],
    ['JPEG (og-*, D-724)', 'out/og.jpg', 'jpeg'],
  ])(
    'D-724 %s: вага записаного файлу дорівнює вазі у звіті, формат і розміри — як у слоті',
    async (_, out, format) => {
      const source = await rawSource();
      const r = await writeOutput(source, { path: out, width: 640, height: 480, maxKb: 300 }, dir);
      const file = path.join(dir, out);
      expect(statSync(file).size).toBe(r.bytes);
      expect(r.kb).toBe(Math.round(r.bytes / 1024));
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual([format, 640, 480]);
    },
  );
});
