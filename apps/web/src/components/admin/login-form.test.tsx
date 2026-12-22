import { apiMessages, authMessages } from '@autohex/contracts';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeQueryClient } from '@/components/providers/query-provider';
import { LoginForm } from './login-form';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function renderForm(next = '/admin/bookings') {
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <LoginForm next={next} />
    </QueryClientProvider>,
  );
  const email = screen.getByRole('textbox', { name: 'Email' });
  const password = screen.getByLabelText('Пароль');
  const submit = screen.getByRole('button', { name: 'Увійти' });
  return { email, password, submit };
}

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockReset();
});

describe('Форма входу адміністратора', () => {
  it('AC-M4-02 хибний пароль → «Невірний email або пароль», пароль очищено і у фокусі, email лишився', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(401, { code: 'UNAUTHORIZED', message: authMessages.invalidCredentials }),
      ),
    );
    const { email, password, submit } = renderForm();
    fireEvent.change(email, { target: { value: 'admin@autohex.local' } });
    fireEvent.change(password, { target: { value: 'wrong-password' } });
    fireEvent.click(submit);

    expect(await screen.findByRole('alert')).toHaveTextContent(authMessages.invalidCredentials);
    expect(password).toHaveValue('');
    expect(email).toHaveValue('admin@autohex.local');
    expect(password).toHaveFocus();
    expect(replace).not.toHaveBeenCalled();
  });

  it('AC-M4-01 правильні дані → запит з нормалізованим email і перехід на next', async () => {
    const fetchFn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
      json(200, {
        user: { id: 'u1', name: 'Адміністратор', email: 'admin@autohex.local', role: 'ADMIN' },
      }),
    );
    vi.stubGlobal('fetch', fetchFn);
    const { email, password, submit } = renderForm('/admin/bookings?status=NEW');
    fireEvent.change(email, { target: { value: ' Admin@AutoHex.local ' } });
    fireEvent.change(password, { target: { value: 'admin-local-only' } });
    fireEvent.click(submit);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/admin/bookings?status=NEW'));
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe('/api/auth/login');
    expect(JSON.parse(String(init?.body))).toEqual({
      email: 'admin@autohex.local',
      password: 'admin-local-only',
    });
    expect(screen.getByRole('button', { name: 'Входимо…' })).toHaveAttribute('aria-busy', 'true');
  });

  it('порожня форма → помилки під полями, фокус на email, запиту немає', async () => {
    const fetchFn = vi.fn();
    vi.stubGlobal('fetch', fetchFn);
    const { email, submit } = renderForm();
    fireEvent.click(submit);
    expect(await screen.findByText(authMessages.emailRequired)).toBeInTheDocument();
    expect(screen.getByText(authMessages.passwordRequired)).toBeInTheDocument();
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription(authMessages.emailRequired);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('AC-M4-06 ліміт спроб і немає мережі → людський текст, введене не губиться', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          json(429, { code: 'RATE_LIMITED', message: apiMessages.rateLimited }),
        )
        .mockRejectedValueOnce(new TypeError('Failed to fetch')),
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { email, password, submit } = renderForm();
    fireEvent.change(email, { target: { value: 'admin@autohex.local' } });
    fireEvent.change(password, { target: { value: 'pass' } });
    fireEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent(apiMessages.rateLimited);
    expect(password).toHaveValue('pass');

    fireEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(apiMessages.network));
  });
});
