import { describe, expect, it } from 'vitest';
import {
  buildPrompt,
  loadImagePrompts,
  parseArgs,
  parseImagePrompts,
  selectSlots,
} from './image-slots';

const md = [
  '```prompt-prefix',
  'Documentary photo.',
  '```',
  '```image-slot',
  JSON.stringify({
    slot: 'hero-workshop',
    page: '/',
    section: 'Герой',
    purpose: 'тест',
    aspectRatio: '4:3',
    variants: 3,
    alt: 'Майстер',
    outputs: [
      {
        path: 'apps/web/public/images/home/hero-workshop.webp',
        width: 960,
        height: 720,
        maxKb: 200,
      },
    ],
    scene: 'A mechanic.',
  }),
  '```',
].join('\n');

describe('image-slots', () => {
  it('реальний docs/image-prompts.md розбирається, усі виходи — .webp, прев’ю og-* — .jpg (D-724)', () => {
    const { prefix, slots } = loadImagePrompts();
    expect(prefix).toContain('No glossy stock-photo look');
    expect(slots.map((s) => s.slot)).toContain('hero-workshop');
    for (const s of slots)
      for (const o of s.outputs)
        expect(o.path.endsWith(s.slot.startsWith('og-') ? '.jpg' : '.webp')).toBe(true);
  });

  it('складає промпт з префікса, сцени і співвідношення сторін', () => {
    const { prefix, slots } = parseImagePrompts(md);
    expect(buildPrompt(prefix, slots[0]!)).toBe(
      'Documentary photo.\n\nScene: A mechanic.\n\nAspect ratio 4:3.',
    );
  });

  it('--only з невідомим слотом пояснює, які є', () => {
    const { slots } = parseImagePrompts(md);
    expect(() => selectSlots(slots, 'nope')).toThrow(/Доступні: hero-workshop/);
  });

  it('розбирає --dry-run і --only, відхиляє невідомі аргументи', () => {
    expect(parseArgs(['--dry-run', '--only', 'hero-workshop'])).toEqual({
      dryRun: true,
      only: 'hero-workshop',
    });
    expect(() => parseArgs(['--key=abc'])).toThrow(/Невідомий аргумент/);
  });
});
