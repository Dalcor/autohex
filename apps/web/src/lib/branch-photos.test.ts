// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BRANCH_PHOTOS, branchPhoto } from './branch-photos';

const PUBLIC = fileURLToPath(new URL('../../public', import.meta.url));

describe('branchPhoto', () => {
  it('D-720 фото є для трьох філій сиду: WebP з public, 640×480, alt українською', () => {
    expect(Object.keys(BRANCH_PHOTOS).sort()).toEqual(['obolon', 'pozniaky', 'teremky']);
    for (const photo of Object.values(BRANCH_PHOTOS)) {
      expect(photo.src).toMatch(/^\/images\/branches\/[a-z]+\.webp$/);
      expect(existsSync(`${PUBLIC}${photo.src}`)).toBe(true);
      expect([photo.width, photo.height]).toEqual([640, 480]);
      expect(photo.alt).toMatch(/^AutoHex [А-ЯІЇЄҐ]/);
    }
  });

  it('D-720 невідома філія (або ключ прототипу) — без фото', () => {
    expect(branchPhoto('podil')).toBeUndefined();
    expect(branchPhoto('toString')).toBeUndefined();
    expect(branchPhoto('obolon')?.src).toBe('/images/branches/obolon.webp');
  });
});
