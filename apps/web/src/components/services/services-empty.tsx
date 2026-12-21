import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { contactPhone } from '@/lib/site';

/**
 * Порожній каталог (docs/spec.md, M1, «Стани»): «Послуги оновлюються. Зателефонуйте: <телефон>».
 * Телефон — головної філії (Оболонь), той самий, що в шапці (D-104).
 */
export function ServicesEmpty() {
  return (
    <EmptyState
      message={`Послуги оновлюються. Зателефонуйте: ${contactPhone.display}`}
      action={
        <Button asChild variant="secondary">
          <a href={contactPhone.href}>
            <Icon icon={Phone} />
            Зателефонувати
          </a>
        </Button>
      }
    />
  );
}
