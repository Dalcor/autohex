'use client';

import { authMessages, type AuthUser } from '@autohex/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { adminLoginUrl, ADMIN_LOGIN_PATH } from '@/lib/admin-auth';
import { loadErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { AdminBar, ToSiteLink } from './admin-bar';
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
              // Рамка зверху прозора: текст табу стоїть на одній лінії з лого.
              'flex min-h-12 items-center border-y-4 border-t-transparent px-2 font-semibold lg:min-h-16',
              active ? 'border-b-accent' : 'border-b-transparent hover:border-b-paper/40',
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Хто увійшов — на мобільному окремим тихим рядком під шапкою (на десктопі ім’я стоїть поруч із «Вийти»). */
function SignedInAs({ name }: { name: string }) {
  return (
    <p className="truncate py-2 text-sm leading-6 text-paper/80">
      Увійшли як <span className="font-semibold text-paper">{name}</span>
    </p>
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
 * Розділи на мобільному — лише коли їх більше одного: інакше таб дублює заголовок сторінки (D-414).
 * На десктопі таб «Заявки» є завжди (spec M5 «UI»); H1 списку заявок там візуально прихований (D-505).
 */
const showNavOnMobile = adminNav.length > 1;

/**
 * Оболонка сторінок адмінки: шапка з розділами, ім’ям адміністратора і «Вийти».
 * Сесію перевіряє GET /auth/me: поки йде — скелетон, 401 — на вхід з `next`, збій — помилка з повтором і «На сайт»,
 * роль не ADMIN — пояснення, «Увійти іншим записом» і «На сайт». Сторінку з кешу браузера («Назад» після виходу)
 * перезавантажує (AC-M4-05).
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const logout = useLogout();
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

  /** Яка кнопка запустила вихід: «Виходимо…» показує лише вона, інші лише неактивні. */
  const [signOutFrom, setSignOutFrom] = useState<'header' | 'block' | 'retry'>('header');
  /** Блок помилки виходу: після нового збою фокус повертається на його кнопку повтору. */
  const logoutErrorRef = useRef<HTMLDivElement>(null);
  const [logoutFailures, setLogoutFailures] = useState(0);
  useEffect(() => {
    if (logoutFailures > 0) logoutErrorRef.current?.querySelector('button')?.focus();
  }, [logoutFailures]);

  /**
   * Помилка виходу лишається на місці, поки йде повтор (кнопка блоку — «Виходимо…»),
   * і зникає лише разом зі сторінкою після успіху.
   */
  const signOut = (from: 'header' | 'block' | 'retry') => {
    setSignOutFrom(from);
    logout.mutate(undefined, {
      // Повне перезавантаження: кеш запитів і стан адмінки не переживають вихід.
      onSuccess: () => window.location.assign(ADMIN_LOGIN_PATH),
      onError: (e) => {
        setLogoutError(loadErrorMessage(e, authMessages.logoutFailed));
        setLogoutFailures((n) => n + 1);
      },
    });
  };

  const checking = me.isPending || unauthorized;
  const user: AuthUser | undefined = me.data?.user;
  const isAdmin = user?.role === 'ADMIN';

  let content: ReactNode;
  if (checking) content = <ShellSkeleton />;
  else if (me.isError)
    content = (
      <div className="max-w-2xl">
        <InlineError
          message={loadErrorMessage(me.error, authMessages.sessionCheckFailed)}
          retrying={me.isFetching}
          onRetry={() => void me.refetch()}
        />
      </div>
    );
  else if (!isAdmin)
    content = (
      <div className="max-w-2xl">
        <InlineError
          message={authMessages.notAdmin}
          actions={
            <>
              <Button
                variant="secondary"
                className="w-full sm:w-auto"
                loading={logout.isPending && signOutFrom === 'block'}
                disabled={logout.isPending}
                loadingText="Виходимо…"
                onClick={() => signOut('block')}
              >
                Увійти іншим записом
              </Button>
              <Button asChild variant="ghost" className="w-full sm:w-auto">
                <Link href="/">На сайт</Link>
              </Button>
            </>
          }
        />
      </div>
    );
  else content = children;

  let mobileRow: ReactNode;
  if (checking) mobileRow = <Skeleton className="my-2 h-6 w-48 bg-paper/20" />;
  else if (user)
    mobileRow = (
      <div className="flex items-center justify-between gap-4">
        {isAdmin && showNavOnMobile && <AdminNav />}
        <SignedInAs name={user.name} />
      </div>
    );

  let actions: ReactNode;
  if (checking) actions = <Skeleton className="h-12 w-24 bg-paper/20" />;
  else if (user)
    actions = (
      <>
        <span className="hidden max-w-48 truncate text-paper/80 lg:block">{user.name}</span>
        <Button
          variant="secondary-on-dark"
          loading={logout.isPending && signOutFrom === 'header'}
          disabled={logout.isPending}
          loadingText="Виходимо…"
          onClick={() => signOut('header')}
        >
          Вийти
        </Button>
      </>
    );
  // Збій перевірки входу: дія в шапці — повернутися на сайт.
  else actions = <ToSiteLink />;

  return (
    <>
      <AdminBar
        nav={
          checking ? (
            <Skeleton className="h-6 w-20 bg-paper/20" />
          ) : isAdmin ? (
            <AdminNav />
          ) : undefined
        }
        mobileRow={mobileRow}
        actions={actions}
      />
      <main className={pageClass} aria-busy={me.isPending || undefined}>
        {logoutError && (
          <div ref={logoutErrorRef} className="mb-6 max-w-2xl">
            <InlineError
              message={logoutError}
              onRetry={() => signOut('retry')}
              retrying={logout.isPending && signOutFrom === 'retry'}
              retryDisabled={logout.isPending}
              retryingText="Виходимо…"
            />
          </div>
        )}
        {content}
      </main>
    </>
  );
}
