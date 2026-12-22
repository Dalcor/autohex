/**
 * Генерує варіанти зображень через Gemini API за docs/image-prompts.md.
 *
 *   npm run images:generate -- --dry-run              # план без запитів до API (ключ не потрібен)
 *   npm run images:generate -- --only hero-workshop   # один слот
 *   npm run images:generate -- --variants 2           # перевизначити кількість варіантів
 *
 * Ключ — ЛИШЕ зі змінної оточення GEMINI_API_KEY. Скрипт його не друкує і не логує.
 * Сирі варіанти: assets/images/raw/<slot>/<slot>-v<N>.<ext>; наявні файли не перезаписуються.
 * Далі — npm run images:process (див. docs/image-prompts.md).
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  RAW_DIR,
  ROOT,
  buildPrompt,
  loadImagePrompts,
  parseArgs,
  selectSlots,
  type ImageSlot,
} from './lib/image-slots';

/**
 * Модель і API — за документацією Gemini API (aistudio.google.com/docs/image-generation, перевірено 2026-12-21):
 * Nano Banana 3 = «gemini-nano-banana-3», запит — POST /v1beta/interactions.
 * Усе перевизначається через env, якщо Google змінить назви.
 */
export const DEFAULT_IMAGE_MODEL = 'gemini-nano-banana-3';
const MODEL = process.env.GEMINI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL;
const API_BASE = process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1beta';
const API_REVISION = process.env.GEMINI_API_REVISION || '2026-05-20';
const IMAGE_SIZE = process.env.GEMINI_IMAGE_SIZE || '2K';
const MIME = 'image/png';

type InteractionResponse = {
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; data?: string; mime_type?: string }>;
  }>;
  // Запасний формат generateContent — на випадок, якщо GEMINI_API_BASE вказує на старий ендпоінт.
  candidates?: Array<{
    content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
  }>;
  error?: { message?: string };
};

function extractImage(json: InteractionResponse): { data: string; mime: string } | null {
  for (const step of json.steps ?? []) {
    if (step.type !== 'model_output') continue;
    for (const c of step.content ?? []) {
      if (c.type === 'image' && c.data) return { data: c.data, mime: c.mime_type ?? MIME };
    }
  }
  for (const cand of json.candidates ?? []) {
    for (const part of cand.content?.parts ?? []) {
      if (part.inlineData?.data)
        return { data: part.inlineData.data, mime: part.inlineData.mimeType ?? MIME };
    }
  }
  return null;
}

function extFor(mime: string): string {
  if (mime.includes('jpeg')) return '.jpg';
  if (mime.includes('webp')) return '.webp';
  return '.png';
}

/** Наступні вільні номери варіантів, щоб не перезаписати вже згенероване чи завантажене вручну. */
function nextVariantNumbers(slot: string, count: number): number[] {
  const dir = path.join(RAW_DIR, slot);
  const taken = new Set<number>();
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) {
      const m = f.match(new RegExp(`^${slot}-v(\\d+)\\.`));
      if (m?.[1]) taken.add(Number(m[1]));
    }
  }
  const out: number[] = [];
  for (let n = 1; out.length < count; n++) if (!taken.has(n)) out.push(n);
  return out;
}

/** Прибирає ключ з будь-якого тексту, що може потрапити в консоль. */
function redact(text: string, key: string): string {
  return key ? text.split(key).join('[GEMINI_API_KEY]') : text;
}

async function requestImage(
  prompt: string,
  slot: ImageSlot,
  key: string,
): Promise<{ data: string; mime: string }> {
  const body = {
    model: MODEL,
    input: [{ type: 'text', text: prompt }],
    response_format: {
      type: 'image',
      mime_type: MIME,
      aspect_ratio: slot.aspectRatio,
      image_size: IMAGE_SIZE,
    },
  };
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`${API_BASE}/interactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
        'Api-Revision': API_REVISION,
      },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as InteractionResponse;
    if (res.ok) {
      const image = extractImage(json);
      if (image) return image;
      throw new Error(
        'API відповів без зображення (можливо, промпт відхилено фільтром безпеки). Спробуйте змінити сцену.',
      );
    }
    const retryable = res.status === 429 || res.status >= 500;
    const reason = redact(json.error?.message ?? res.statusText, key);
    if (!retryable || attempt === 3) {
      const hint =
        res.status === 401 || res.status === 403
          ? ' Перевірте, що GEMINI_API_KEY правильний і для проєкту ввімкнено Gemini API.'
          : res.status === 404
            ? ` Модель «${MODEL}» не знайдено: перевірте назву в документації і задайте GEMINI_IMAGE_MODEL.`
            : res.status === 429
              ? ' Вичерпано ліміт запитів або бюджет: зачекайте або перевірте ліміти в Google AI Studio.'
              : '';
      throw new Error(`Gemini API: ${res.status} ${reason}.${hint}`);
    }
    const waitMs = 2000 * attempt * attempt;
    console.warn(`  ${res.status}: повтор через ${waitMs / 1000} с…`);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  throw new Error('Не вдалося отримати зображення');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const { prefix, slots: all } = loadImagePrompts();
  const slots = selectSlots(all, args.only);

  const plan = slots.map((s) => ({
    slot: s,
    numbers: nextVariantNumbers(s.slot, args.variants ?? s.variants),
  }));
  const total = plan.reduce((n, p) => n + p.numbers.length, 0);

  console.warn(`Модель: ${MODEL} · розмір ${IMAGE_SIZE} · запитів: ${total}`);
  for (const { slot, numbers } of plan) {
    const files = numbers.map((n) => `${slot.slot}-v${n}${extFor(MIME)}`).join(', ');
    console.warn(
      `\n• ${slot.slot} (${slot.aspectRatio}) → assets/images/raw/${slot.slot}/: ${files}`,
    );
    console.warn(`  ${slot.page} · ${slot.section}`);
    if (args.dryRun) {
      const prompt = buildPrompt(prefix, slot);
      console.warn(
        `  Промпт (${prompt.length} символів): …${prompt.slice(prefix.length + 2, prefix.length + 162)}…`,
      );
    }
  }

  if (args.dryRun) {
    console.warn('\n--dry-run: запитів до API не було. Ключ не потрібен і не перевірявся.');
    return;
  }

  const key = process.env.GEMINI_API_KEY ?? '';
  if (!key) {
    console.error(
      [
        '',
        'GEMINI_API_KEY не задано — генерацію не запущено.',
        'Що зробити:',
        '  1. Створіть ключ у Google AI Studio на особистому акаунті й задайте ліміт витрат (docs/setup.md → «Зображення через Gemini API»).',
        '  2. Передайте ключ лише через змінну оточення, напр.:',
        '       GEMINI_API_KEY="$(op read op://Personal/Gemini/credential)" npm run images:generate',
        '     або покладіть його в локальний .env (він у .gitignore) і запустіть:',
        '       npx tsx --env-file=.env scripts/generate-images.ts',
        '  3. Або згенеруйте вручну в застосунку Gemini: docs/image-prompts.md → «Як згенерувати вручну».',
      ].join('\n'),
    );
    process.exit(1);
  }

  let ok = 0;
  for (const { slot, numbers } of plan) {
    const dir = path.join(RAW_DIR, slot.slot);
    mkdirSync(dir, { recursive: true });
    for (const n of numbers) {
      process.stderr.write(`  ${slot.slot} v${n}… `);
      try {
        const image = await requestImage(buildPrompt(prefix, slot), slot, key);
        const file = path.join(dir, `${slot.slot}-v${n}${extFor(image.mime)}`);
        writeFileSync(file, Buffer.from(image.data, 'base64'));
        console.warn(`збережено ${path.relative(ROOT, file)}`);
        ok++;
      } catch (e) {
        console.warn(`помилка: ${redact(e instanceof Error ? e.message : String(e), key)}`);
      }
    }
  }
  console.warn(
    `\nГотово: ${ok} з ${total}. Далі: оберіть варіанти в assets/images/selection.json і запустіть npm run images:process.`,
  );
  if (ok < total) process.exit(1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
