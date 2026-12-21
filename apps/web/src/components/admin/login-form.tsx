'use client';

import { apiMessages, loginSchema, type Login, type LoginInput } from '@autohex/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { PasswordField } from '@/components/ui/password-field';
import { TextField } from '@/components/ui/text-field';
import { ApiRequestError } from '@/lib/api';
import { useHydrated } from '@/lib/use-hydrated';
import { meQueryKey, useLogin } from './auth-queries';

/**
 * Форма входу адміністратора (docs/spec.md M4). Схема — `loginSchema` з contracts (та сама, що в API).
 * Хибні дані: текст «Невірний email або пароль» під полями, пароль очищено, email лишається (AC-M4-02).
 * Успіх: перехід на `next` (уже перевірений `safeAdminNext`) або `/admin/bookings` (AC-M4-01, AC-M4-03).
 */
export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  // До гідратації форма не відправляється: інакше браузер надіслав би її сам, без перевірки і без JS.
  const ready = useHydrated();

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm<LoginInput, unknown, Login>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const { user } = await login.mutateAsync(values);
      queryClient.setQueryData(meQueryKey, { user });
      setRedirecting(true);
      router.replace(next);
    } catch (e) {
      const err =
        e instanceof ApiRequestError
          ? e
          : new ApiRequestError('INTERNAL', apiMessages.internal, 500);
      const fieldErrors = Object.entries(err.fields).filter(
        ([name]) => name === 'email' || name === 'password',
      );
      if (err.code === 'VALIDATION_ERROR' && fieldErrors.length) {
        for (const [name, message] of fieldErrors) {
          setError(name as keyof LoginInput, { message }, { shouldFocus: true });
        }
        return;
      }
      setFormError(err.message);
      if (err.code === 'UNAUTHORIZED') {
        setValue('password', '');
        setFocus('password');
      }
    }
  });

  const busy = login.isPending || redirecting;

  return (
    <Card>
      <form
        method="post"
        noValidate
        onSubmit={onSubmit}
        data-ready={ready || undefined}
        aria-label="Вхід в адмінку"
        className="flex flex-col gap-6"
      >
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="off"
          spellCheck={false}
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Пароль"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        {formError && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-md border border-danger/40 bg-surface p-4 text-base"
          >
            <Icon icon={AlertCircle} className="mt-0.5 text-danger" />
            {formError}
          </p>
        )}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={busy}
          loadingText="Входимо…"
          disabled={!ready}
        >
          Увійти
        </Button>
      </form>
    </Card>
  );
}
