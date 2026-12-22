import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Сторінка помилки', robots: { index: false } };
// Рендериться на кожен запит: під час збірки сторінка не пререндериться (інакше build упаде).
export const dynamic = 'force-dynamic';

/**
 * Вітрина стану «сторінка не завантажилась» (app/error.tsx): сторінка навмисно падає під час рендеру.
 * Для e2e і скріншотів design-reviewer.
 */
export default function ErrorPreviewPage(): never {
  throw new Error('Навмисна помилка вітрини: перевірка app/error.tsx');
}
