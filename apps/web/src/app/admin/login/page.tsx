import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminBar } from '@/components/admin/admin-bar';
import { LoginForm } from '@/components/admin/login-form';
import { safeAdminNext } from '@/lib/admin-auth';

export const metadata: Metadata = { title: 'Вхід' };

/** `/admin/login` (docs/spec.md M4). `?next=` перевіряється на сервері — лише сторінки адмінки. */
export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next } = await searchParams;
  return (
    <>
      <AdminBar
        actions={
          <Link
            href="/"
            className="flex min-h-12 items-center px-2 font-semibold underline-offset-4 hover:underline"
          >
            На сайт
          </Link>
        }
      />
      <main className="mx-auto w-full max-w-page px-4 py-8 sm:px-6 lg:px-12 lg:py-16 xl:px-0">
        <div className="mx-auto flex max-w-md flex-col gap-6">
          <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">
            Вхід в адмінку
          </h1>
          <LoginForm next={safeAdminNext(next)} />
          <p className="text-sm text-ink-muted">
            Немає доступу або забули пароль — зверніться до власника мережі AutoHex.
          </p>
        </div>
      </main>
    </>
  );
}
