import { describe, expect, it } from 'vitest';
import { testDbUrl, worktreeDbPrefix } from './test-db';

describe('бази інтеграційних тестів (D-107)', () => {
  it('префікс — з назви теки робочої копії, щоб worktree не ділили базу', () => {
    expect(worktreeDbPrefix('/w/autohex-m1')).toBe('autohex_m1');
    expect(worktreeDbPrefix('/w/autohex-step1')).toBe('autohex_step1');
    expect(worktreeDbPrefix('/home/runner/work/autohex/autohex')).toBe('autohex');
    expect(worktreeDbPrefix('/w/My Repo')).toBe('autohex_my_repo');
  });

  it('без TEST_DATABASE_URL — база від теки; з нею — від назви її бази', () => {
    expect(testDbUrl('services', {}, '/w/autohex-m2')).toBe(
      'postgresql://autohex:autohex@localhost:5432/autohex_m2_services_test',
    );
    expect(
      testDbUrl(
        'services',
        { TEST_DATABASE_URL: 'postgresql://u:p@db:5433/autohex_m1_test?schema=public' },
        '/w/autohex-m2',
      ),
    ).toBe('postgresql://u:p@db:5433/autohex_m1_services_test?schema=public');
  });
});
