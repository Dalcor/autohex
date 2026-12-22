/**
 * Обробка зображень (спільна для генерації через API і ручної):
 * бере обраний варіант з assets/images/raw/<slot>/, ріже під розміри з docs/image-prompts.md,
 * конвертує у WebP (прев’ю og-* — у JPEG, D-724) з потрібною вагою і кладе туди, де його чекає сайт.
 *
 *   npm run images:process                       # усі слоти, для яких є сирі файли
 *   npm run images:process -- --only hero-workshop
 *
 * Вибір варіанта — assets/images/selection.json: { "<slot>": "<файл у raw/<slot>/>" }.
 * Немає вибору → береться перший файл за іменем, і це позначається у звіті.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {
  RAW_DIR,
  RAW_EXTENSIONS,
  ROOT,
  SELECTION_FILE,
  loadImagePrompts,
  parseArgs,
  selectSlots,
  type ImageOutput,
} from './lib/image-slots';

const QUALITY_STEPS = [80, 75, 70, 65, 60];

function readSelection(): Record<string, string> {
  if (!existsSync(SELECTION_FILE)) return {};
  const json = JSON.parse(readFileSync(SELECTION_FILE, 'utf8')) as unknown;
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    throw new Error('assets/images/selection.json має бути об’єктом { "slot": "файл" }');
  }
  return json as Record<string, string>;
}

function rawFiles(slot: string): string[] {
  const dir = path.join(RAW_DIR, slot);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => (RAW_EXTENSIONS as readonly string[]).includes(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

/** Ріже «cover» з розумним фокусом і підбирає якість, щоб влізти в maxKb. */
async function writeOutput(
  source: string,
  out: ImageOutput,
): Promise<{ kb: number; quality: number; overLimit: boolean }> {
  const target = path.join(ROOT, out.path);
  mkdirSync(path.dirname(target), { recursive: true });
  let last = { kb: 0, quality: 0, buffer: Buffer.alloc(0) };
  for (const quality of QUALITY_STEPS) {
    const resized = sharp(source)
      .rotate()
      .resize(out.width, out.height, { fit: 'cover', position: sharp.strategy.attention });
    const buffer = await (
      out.path.endsWith('.jpg')
        ? resized.jpeg({ quality, mozjpeg: true, progressive: true })
        : resized.webp({ quality, effort: 6, smartSubsample: true })
    ).toBuffer();
    last = { kb: Math.round(buffer.length / 1024), quality, buffer };
    if (last.kb <= out.maxKb) break;
  }
  // Буфер уже закодовано з підібраною якістю — пишемо як є (sharp(...).toFile перекодував би ще раз з якістю за замовчуванням).
  writeFileSync(target, last.buffer);
  return { kb: last.kb, quality: last.quality, overLimit: last.kb > out.maxKb };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.dryRun || args.variants) throw new Error('process-images приймає лише --only <slot>');
  const { slots: all } = loadImagePrompts();
  const slots = selectSlots(all, args.only);
  const selection = readSelection();

  const report: string[] = [];
  let processed = 0;
  let problems = 0;

  for (const slot of slots) {
    const files = rawFiles(slot.slot);
    if (files.length === 0) {
      report.push(
        `– ${slot.slot}: немає сирих файлів у assets/images/raw/${slot.slot}/ — пропущено`,
      );
      if (args.only) problems++;
      continue;
    }
    const chosen = selection[slot.slot];
    let file: string;
    let note: string;
    if (chosen) {
      if (!files.includes(chosen)) {
        report.push(
          `✗ ${slot.slot}: у selection.json вказано «${chosen}», але такого файлу немає (є: ${files.join(', ')})`,
        );
        problems++;
        continue;
      }
      file = chosen;
      note = 'обрано в selection.json';
    } else {
      file = files[0] as string;
      note = 'ВИБОРУ НЕМАЄ — взято перший файл; вкажіть варіант у assets/images/selection.json';
    }

    const source = path.join(RAW_DIR, slot.slot, file);
    const meta = await sharp(source).metadata();
    report.push(
      `✓ ${slot.slot}: ${file} (${meta.width}×${meta.height}, ${Math.round(statSync(source).size / 1024)} КБ) — ${note}`,
    );
    for (const out of slot.outputs) {
      const r = await writeOutput(source, out);
      const flag = r.overLimit
        ? ` ✗ більше ліміту ${out.maxKb} КБ навіть при якості ${r.quality}`
        : '';
      if (r.overLimit) problems++;
      report.push(
        `    → ${out.path} ${out.width}×${out.height}, ${r.kb} КБ, якість ${r.quality}${flag}`,
      );
    }
    processed++;
  }

  console.warn(report.join('\n'));
  console.warn(`\nОброблено слотів: ${processed} з ${slots.length}.`);
  if (problems > 0) process.exit(1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
