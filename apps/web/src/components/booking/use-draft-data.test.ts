import { describe, expect, it } from 'vitest';
import { combinedState, stateOf } from './use-draft-data';

const q = (over: Partial<Parameters<typeof stateOf>[0]>) => ({
  data: undefined,
  isPending: false,
  isError: false,
  isFetching: false,
  error: null,
  refetch: () => undefined,
  ...over,
});

describe('стан даних зведення', () => {
  it('завантаження без даних — pending; помилка без даних — error з повтором', () => {
    expect(stateOf(q({ isPending: true })).status).toBe('pending');
    expect(stateOf(q({ isError: true, error: new Error('x') })).status).toBe('error');
  });

  it('невдалий фоновий перезапит з уже показаними даними — ok, зведення не ховається', () => {
    expect(
      stateOf(q({ data: { categories: [] }, isError: true, error: new Error('x') })).status,
    ).toBe('ok');
  });

  it('помилка важливіша за завантаження; обидва готові — ok', () => {
    const err = stateOf(q({ isError: true, error: new Error('x') }));
    expect(combinedState({ status: 'pending' }, err).status).toBe('error');
    expect(combinedState({ status: 'ok' }, { status: 'pending' }).status).toBe('pending');
    expect(combinedState({ status: 'ok' }, { status: 'ok' }).status).toBe('ok');
  });
});
