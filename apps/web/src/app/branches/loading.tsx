import { BranchRowsSkeleton } from '@/components/branches/branch-row';
import { BranchesPageShell } from './page-shell';

/** Поки сервер чекає API — скелетон трьох рядків філій під справжнім заголовком. */
export default function BranchesLoading() {
  return (
    <BranchesPageShell footer={false}>
      <BranchRowsSkeleton photo />
    </BranchesPageShell>
  );
}
