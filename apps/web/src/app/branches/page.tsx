import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { BranchesList } from '@/components/branches/branches-list';
import { prefetchBranches } from '@/lib/prefetch';
import { BranchesPageShell } from './page-shell';

export const metadata: Metadata = {
  title: 'Філії',
  description:
    'СТО AutoHex на Оболоні, Позняках і Теремках: адреси, телефони, графік роботи і запис онлайн.',
};

/** /branches — список філій (docs/spec.md, M2). Дані з API вже в HTML; стани — у BranchesList. */
export default async function BranchesPage() {
  const state = await prefetchBranches();
  return (
    <BranchesPageShell>
      <HydrationBoundary state={state}>
        <BranchesList />
      </HydrationBoundary>
    </BranchesPageShell>
  );
}
