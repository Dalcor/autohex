import { describe, expect, it } from 'vitest';
import { resolveApiUrl } from './api-url';

describe('resolveApiUrl', () => {
  it('явний API_PORT з команди перемагає API_URL з .env.local (ізоляція worktree)', () => {
    expect(resolveApiUrl({ API_PORT: '4101', API_URL: 'http://localhost:4000' })).toBe(
      'http://localhost:4101',
    );
  });

  it('без API_PORT — API_URL без кінцевого слеша, інакше localhost:4000', () => {
    expect(resolveApiUrl({ API_URL: 'https://api.example.com/' })).toBe('https://api.example.com');
    expect(resolveApiUrl({})).toBe('http://localhost:4000');
  });
});
