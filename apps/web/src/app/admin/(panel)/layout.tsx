import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';
import { ToastProvider } from '@/components/ui/toast';

/**
 * Сторінки адмінки після входу (група `(panel)`; `/admin/login` — поза нею, без перевірки сесії).
 * `connection()` робить сторінки динамічними: браузер не бере їх з кешу після виходу (AC-M4-05).
 */
export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <ToastProvider>
      <AdminShell>{children}</AdminShell>
    </ToastProvider>
  );
}
