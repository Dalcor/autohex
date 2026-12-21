import { TEST_CLIENT_FETCH_HEADER, type BranchList } from '@autohex/contracts';
import { dehydrate, QueryClient, type DehydratedState } from '@tanstack/react-query';
import { headers } from 'next/headers';
import { connection } from 'next/server';
import { serverApiFetch } from './api-server';
import { branchesQueryKey } from './branches';

/** Скільки сервер Next чекає API, перш ніж віддати сторінку і дати браузеру спробувати самому. */
const PREFETCH_TIMEOUT_MS = 4_000;

/** e2e просить не завантажувати дані на сервері, щоб перехопити запит у браузері (D-200). */
async function clientFetchOnly(): Promise<boolean> {
  if (process.env.E2E_FORWARD_TEST_NOW !== '1') return false;
  return (await headers()).get(TEST_CLIENT_FETCH_HEADER) === '1';
}

/**
 * Філії для Server Component: дані потрапляють у HTML (адреси й телефони видно без JS і пошуковикам),
 * а клієнтські блоки підхоплюють їх з кешу TanStack Query без повторного запиту.
 * Збій API тут не ламає сторінку: невдалий запит не передається, блок повторить його в браузері
 * і покаже скелетон, а потім дані або помилку з «Спробувати ще раз».
 */
export async function prefetchBranches(): Promise<DehydratedState> {
  // Статус «відкрито зараз» залежить від часу: сторінка завжди рендериться на запит, а не під час збірки.
  await connection();
  const client = new QueryClient();
  if (!(await clientFetchOnly())) {
    await client.prefetchQuery({
      queryKey: branchesQueryKey,
      queryFn: () =>
        serverApiFetch<BranchList>('/branches', {
          signal: AbortSignal.timeout(PREFETCH_TIMEOUT_MS),
        }),
    });
  }
  return dehydrate(client);
}
