import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT, type ImageOutput } from './image-slots';

const QUALITY_STEPS = [80, 75, 70, 65, 60];

export type WriteResult = { bytes: number; kb: number; quality: number; overLimit: boolean };

/**
 * Ріже «cover» з розумним фокусом, кодує у WebP (прев’ю og-* з .jpg — у JPEG, D-724) і підбирає якість, щоб влізти
 * в maxKb. Пише саме той буфер, вагу якого звітує: повторне кодування (`sharp(buffer).toFile`) дало б інший файл.
 * `root` — корінь, від якого рахується `out.path` (у тестах — тимчасова тека).
 */
export async function writeOutput(
  source: string,
  out: ImageOutput,
  root: string = ROOT,
): Promise<WriteResult> {
  const target = path.join(root, out.path);
  mkdirSync(path.dirname(target), { recursive: true });
  let last = { bytes: 0, quality: 0, buffer: Buffer.alloc(0) };
  for (const quality of QUALITY_STEPS) {
    const resized = sharp(source)
      .rotate()
      .resize(out.width, out.height, { fit: 'cover', position: sharp.strategy.attention });
    const buffer = await (
      out.path.endsWith('.jpg')
        ? resized.jpeg({ quality, mozjpeg: true, progressive: true })
        : resized.webp({ quality, effort: 6, smartSubsample: true })
    ).toBuffer();
    last = { bytes: buffer.length, quality, buffer };
    if (Math.round(buffer.length / 1024) <= out.maxKb) break;
  }
  writeFileSync(target, last.buffer);
  const kb = Math.round(last.bytes / 1024);
  return { bytes: last.bytes, kb, quality: last.quality, overLimit: kb > out.maxKb };
}
