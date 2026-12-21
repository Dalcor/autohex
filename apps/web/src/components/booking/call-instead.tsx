import { contactPhone } from '@/lib/site';

/**
 * Запасна дія в помилці кроку майстра: записатися телефоном, якщо повтор не допомагає.
 * Номер — філії, якщо вона вже обрана, інакше загальний.
 */
export function CallInstead({ phone }: { phone?: { href: string; display: string } }) {
  const p = phone ?? contactPhone;
  return (
    <a
      href={p.href}
      className="flex min-h-12 items-center font-semibold underline underline-offset-4"
    >
      або зателефонуйте {p.display}
    </a>
  );
}
