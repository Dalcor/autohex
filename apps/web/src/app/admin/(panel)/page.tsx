import { redirect } from 'next/navigation';
import { ADMIN_HOME_PATH } from '@/lib/admin-auth';

/** `/admin` — розділ за замовчуванням: заявки. */
export default function AdminIndexPage() {
  redirect(ADMIN_HOME_PATH);
}
