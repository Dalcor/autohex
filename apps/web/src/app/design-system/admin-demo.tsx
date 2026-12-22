'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { Pagination } from '@/components/ui/pagination';
import { Textarea } from '@/components/ui/textarea';
import { ToastProvider, useToast } from '@/components/ui/toast';

function Demo() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <FilterTabs
        label="Статус заявок (приклад)"
        tabs={[
          { key: 'new', label: 'Нові', count: 3, href: '#tabs', active: true },
          { key: 'confirmed', label: 'Підтверджені', count: 12, href: '#tabs', active: false },
          { key: 'all', label: 'Усі', count: 41, href: '#tabs', active: false },
        ]}
      />
      <Pagination page={2} totalPages={3} hrefFor={() => '#pages'} />
      <div className="flex flex-wrap gap-4">
        <Button variant="primary" onClick={() => toast('Статус змінено: Підтверджена')}>
          Показати тост
        </Button>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Скасувати
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Скасувати заявку AH-1042?"
        description="Час звільниться для запису на сайті. Клієнт не отримає повідомлення сам — зателефонуйте йому."
        confirmLabel="Скасувати заявку"
        cancelLabel="Не скасовувати"
        onConfirm={() => setOpen(false)}
      >
        <Textarea label="Причина" optional rows={3} maxLength={500} />
      </ConfirmDialog>
    </div>
  );
}

/** Компоненти адмінки (M5): таби-фільтри, пагінація, тост, діалог підтвердження. */
export function AdminDemo() {
  return (
    <ToastProvider>
      <Demo />
    </ToastProvider>
  );
}
