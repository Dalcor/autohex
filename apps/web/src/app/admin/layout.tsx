import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/** Адмінка: не індексується, у вкладці — «… · AutoHex Адмінка» (M5 додасть лічильник нових заявок). */
export const metadata: Metadata = {
  title: { default: 'AutoHex Адмінка', template: '%s · AutoHex Адмінка' },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
