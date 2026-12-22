import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Корінь репозиторію (scripts/lib → ../..). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const PROMPTS_FILE = path.join(ROOT, 'docs/image-prompts.md');
export const RAW_DIR = path.join(ROOT, 'assets/images/raw');
export const SELECTION_FILE = path.join(ROOT, 'assets/images/selection.json');
export const RAW_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'] as const;

export type ImageOutput = { path: string; width: number; height: number; maxKb: number };

export type ImageSlot = {
  slot: string;
  page: string;
  section: string;
  purpose: string;
  aspectRatio: string;
  variants: number;
  alt: string;
  outputs: ImageOutput[];
  scene: string;
};

function fencedBlocks(markdown: string, lang: string): string[] {
  const re = new RegExp('```' + lang + '\\n([\\s\\S]*?)\\n```', 'g');
  return Array.from(markdown.matchAll(re), (m) => m[1] ?? '');
}

function assertSlot(value: unknown, index: number): ImageSlot {
  const v = value as Partial<ImageSlot>;
  const where = `image-slot #${index + 1}${v.slot ? ` (${v.slot})` : ''}`;
  if (!v.slot || !/^[a-z0-9-]+$/.test(v.slot))
    throw new Error(`${where}: поле slot — лише a-z, 0-9 і дефіс`);
  if (!v.scene) throw new Error(`${where}: порожнє поле scene`);
  if (!v.aspectRatio || !/^\d+:\d+$/.test(v.aspectRatio))
    throw new Error(`${where}: aspectRatio має бути як «4:3»`);
  if (!Number.isInteger(v.variants) || (v.variants ?? 0) < 1)
    throw new Error(`${where}: variants — ціле ≥ 1`);
  if (!Array.isArray(v.outputs) || v.outputs.length === 0)
    throw new Error(`${where}: потрібен хоча б один outputs`);
  for (const o of v.outputs) {
    // Виняток (D-724): прев’ю посилань (слоти og-*) — JPEG, бо Viber і частина WhatsApp не показують WebP у прев’ю.
    const jpegAllowed = v.slot.startsWith('og-') && o.path?.endsWith('.jpg');
    if (!o.path?.endsWith('.webp') && !jpegAllowed)
      throw new Error(
        `${where}: вихідний файл має бути .webp; .jpg — лише для прев’ю og-* (${o.path})`,
      );
    if (!(o.width > 0 && o.height > 0 && o.maxKb > 0))
      throw new Error(`${where}: width, height, maxKb мають бути > 0`);
  }
  return v as ImageSlot;
}

/** Розбирає docs/image-prompts.md: спільний префікс і слоти. */
export function parseImagePrompts(markdown: string): { prefix: string; slots: ImageSlot[] } {
  const prefixes = fencedBlocks(markdown, 'prompt-prefix');
  if (prefixes.length !== 1)
    throw new Error('У docs/image-prompts.md має бути рівно один блок ```prompt-prefix');
  const slots = fencedBlocks(markdown, 'image-slot').map((raw, i) => {
    try {
      return assertSlot(JSON.parse(raw), i);
    } catch (e) {
      if (e instanceof SyntaxError)
        throw new Error(`image-slot #${i + 1}: невалідний JSON (${e.message})`);
      throw e;
    }
  });
  const seen = new Set<string>();
  for (const s of slots) {
    if (seen.has(s.slot)) throw new Error(`Слот «${s.slot}» описано двічі`);
    seen.add(s.slot);
  }
  return { prefix: (prefixes[0] ?? '').trim(), slots };
}

export function loadImagePrompts(file = PROMPTS_FILE): { prefix: string; slots: ImageSlot[] } {
  return parseImagePrompts(readFileSync(file, 'utf8'));
}

/** Повний промпт: префікс + сцена + співвідношення сторін. */
export function buildPrompt(prefix: string, slot: ImageSlot): string {
  return `${prefix}\n\nScene: ${slot.scene}\n\nAspect ratio ${slot.aspectRatio}.`;
}

/** Фільтр за --only <slot>; невідомий слот — зрозуміла помилка зі списком доступних. */
export function selectSlots(slots: ImageSlot[], only: string | undefined): ImageSlot[] {
  if (!only) return slots;
  const found = slots.filter((s) => s.slot === only);
  if (found.length === 0) {
    throw new Error(`Слот «${only}» не знайдено. Доступні: ${slots.map((s) => s.slot).join(', ')}`);
  }
  return found;
}

/** Простий розбір аргументів: --dry-run, --only <slot>, --variants <n>. */
export function parseArgs(argv: string[]): { dryRun: boolean; only?: string; variants?: number } {
  const out: { dryRun: boolean; only?: string; variants?: number } = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--only') out.only = argv[++i];
    else if (a?.startsWith('--only=')) out.only = a.slice('--only='.length);
    else if (a === '--variants') out.variants = Number(argv[++i]);
    else if (a?.startsWith('--variants=')) out.variants = Number(a.slice('--variants='.length));
    else
      throw new Error(
        `Невідомий аргумент «${a}». Доступні: --dry-run, --only <slot>, --variants <n>`,
      );
  }
  if (out.only === undefined && argv.includes('--only'))
    throw new Error('Після --only вкажіть назву слота');
  if (out.variants !== undefined && !(Number.isInteger(out.variants) && out.variants > 0)) {
    throw new Error('--variants має бути цілим числом ≥ 1');
  }
  return out;
}
