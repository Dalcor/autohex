'use client';

import { authMessages, type AuthUser } from '@autohex/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { adminLoginUrl, ADMIN_LOGIN_PATH } from '@/lib/admin-auth';
import { loadErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { AdminBar } from './admin-bar';
import { isUnauthorized, useLogout, useMe } from './auth-queries';

/** Розділи адмінки. «Статистика» з’явиться в 1.1 (M8). */
const adminNav = [{ href: '/admin/bookings', label: 'Заявки' }] as const;

const pageClass = 'mx-auto w-full max-w-page px-4 py-8 sm:px-6 lg:px-12 lg:py-12 xl:px-0';

function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Розділи адмінки" className="flex">
      {adminNav.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-12 items-center border-b-4 px-2 font-semibold lg:min-h-16',
              active ? 'border-accent' : 'border-transparent hover:border-paper/40',
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function LogoutButton({ onError }: { onError: (message: string | null) => void }) {
  const logout = useLogout();
  return (
    <Button
      variant="secondary-on-dark"
      loading={logout.isPending}
      loadingText="Виходимо…"
      onClick={() => {
        onError(null);
        logout.mutate(undefined, {
          // Повне перезавантаження: кеш запитів і стан адмінки не переживають вихід.
          onSuccess: () => window.location.assign(ADMIN_LOGIN_PATH),
          onError: (e) => onError(loadErrorMessage(e, authMessages.logoutFailed)),
        });
      }}
    >
      Вийти
    </Button>
  );
}

/** Скелетон під структуру сторінки розділу: заголовок і блок вмісту. */
function ShellSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <Skeleton className="h-9 w-40 lg:h-12 lg:w-56" />
      <Skeleton className="h-24 w-full max-w-2xl rounded-md" />
    </div>
  );
}

/**
 * Оболонка сторінок адмінки: шапка з розділами, ім’ям адміністратора і «Вийти».
 * Сесію перевіряє GET /auth/me: поки йде — скелетон, 401 — на вхід з `next`, збій — помилка з повтором,
 * роль не ADMIN — пояснення і «Вийти». Сторінку з кешу браузера («Назад» після виходу) перезавантажує (AC-M4-05).
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const unauthorized = me.isError && isUnauthorized(me.error);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  useEffect(() => {
    if (unauthorized) router.replace(adminLoginUrl(`${pathname}${window.location.search}`));
  }, [unauthorized, pathname, router]);

  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const user: AuthUser | undefined = me.data?.user;
  const isAdmin = user?.role === 'ADMIN';

  let content: ReactNode;
  if (me.isPending || unauthorized) content = <ShellSkeleton />;
  else if (me.isError)
    content = (
      <InlineError
        message={loadErrorMessage(me.error)}
        retrying={me.isFetching}
        onRetry={() => void me.refetch()}
      />
    );
  else if (!isAdmin) content = <InlineError message={authMessages.notAdmin} />;
  else content = children;

  return (
    <>
      <AdminBar
        nav={
          me.isPending || unauthorized ? (
            <div className="flex min-h-12 items-center lg:min-h-16">
              <Skeleton className="h-6 w-20 bg-paper/20" />
            </div>
          ) : isAdmin && user ? (
            <div className="flex items-center justify-between gap-4">
              <AdminNav />
              {/* На мобільному ім’я — у рядку розділів, на десктопі — поруч із «Вийти». */}
              <span className="truncate text-sm text-paper/80 lg:hidden">{user.name}</span>
            </div>
          ) : undefined
        }
        actions={
          me.isPending || unauthorized ? (
            <Skeleton className="h-12 w-24 bg-paper/20" />
          ) : user ? (
            <>
              <span className="hidden max-w-48 truncate text-paper/80 lg:block">{user.name}</span>
              <LogoutButton onError={setLogoutError} />
            </>
          ) : null
        }
      />
      <main className={pageClass} aria-busy={me.isPending || undefined}>
        {logoutError && (
          <div className="mb-6">
            <InlineError message={logoutError} />
          </div>
        )}
        {content}
      </main>
    </>
  );
}
