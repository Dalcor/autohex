/**
 * Фото філій: slug → WebP у public/images/branches (D-720). Фото — статичний файл сайту, тому мапа живе у web,
 * а не в контракті й базі. Розміри — справжні розміри файлів (без CLS), alt — що на фото (docs/image-prompts.md).
 * Нової філії без фото тут немає → рядок і крок «Філія» показуються без фото.
 */
export type BranchPhoto = { src: string; alt: string; width: number; height: number };

const SIZE = { width: 640, height: 480 } as const;

export const BRANCH_PHOTOS: Readonly<Record<string, BranchPhoto>> = {
  obolon: {
    src: '/images/branches/obolon.webp',
    alt: 'AutoHex Оболонь з вулиці: світлий бокс з двома воротами, у відчинених — авто на підйомнику',
    ...SIZE,
  },
  pozniaky: {
    src: '/images/branches/pozniaky.webp',
    alt: 'AutoHex Позняки з вулиці: темна будівля з трьома відчиненими боксами',
    ...SIZE,
  },
  teremky: {
    src: '/images/branches/teremky.webp',
    alt: 'AutoHex Теремки всередині: стійка прийомки і вікно в робочу зону з авто на підйомнику',
    ...SIZE,
  },
};

export function branchPhoto(slug: string): BranchPhoto | undefined {
  return Object.hasOwn(BRANCH_PHOTOS, slug) ? BRANCH_PHOTOS[slug] : undefined;
}
