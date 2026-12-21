import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '@/lib/api';
import { EmptyState } from './empty-state';
import { QueryView } from './query-view';

type Q = Parameters<typeof QueryView<string[]>>[0]['query'];
const base = {
  data: undefined,
  error: null,
  isPending: false,
  isError: false,
  isFetching: false,
  refetch: vi.fn(),
};
const q = (over: Partial<Q>) => ({ ...base, ...over }) as Q;

function view(query: Q) {
  return render(
    <QueryView
      query={query}
      skeleton={<div data-testid="skeleton" />}
      isEmpty={(d) => d.length === 0}
      empty={<EmptyState message="Послуг поки немає." />}
    >
      {(items) => (
        <ul>
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
    </QueryView>,
  );
}

describe('QueryView — чотири стани', () => {
  it('завантаження → скелетон', () => {
    view(q({ isPending: true }));
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
  });

  it('AC-M0-03 500 → людський текст і «Спробувати ще раз», без Error/500/stack/{', () => {
    const refetch = vi.fn();
    const { container } = view(
      q({
        isError: true,
        error: new ApiRequestError('INTERNAL', 'Error: stack {500}', 500),
        refetch,
      }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не вдалося завантажити дані. Спробуйте ще раз.',
    );
    expect(container.textContent).not.toMatch(/Error|\b500\b|stack|\{/);
    fireEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('контекстний текст збою: «Не вдалося завантажити ціни…»', () => {
    render(
      <QueryView
        query={q({ isError: true, error: new ApiRequestError('INTERNAL', 'x', 500) })}
        skeleton={null}
        errorMessage="Не вдалося завантажити ціни. Спробуйте ще раз."
      >
        {() => null}
      </QueryView>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не вдалося завантажити ціни. Спробуйте ще раз.',
    );
  });

  it('порожньо → EmptyState', () => {
    view(q({ data: [] }));
    expect(screen.getByText('Послуг поки немає.')).toBeInTheDocument();
  });

  it('успіх → дані', () => {
    view(q({ data: ['Заміна оливи'] }));
    expect(screen.getByRole('listitem')).toHaveTextContent('Заміна оливи');
  });
});
