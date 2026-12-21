'use client';

import { useState } from 'react';
import { AnchorTabs } from '@/components/ui/anchor-tabs';

const items = [
  { id: 'demo-diagnostics', label: 'Діагностика' },
  { id: 'demo-maintenance', label: 'ТО' },
  { id: 'demo-brakes', label: 'Гальма' },
  { id: 'demo-suspension', label: 'Ходова' },
  { id: 'demo-tires', label: 'Шини' },
];

/** Таби-якорі категорій прайсу: на вітрині лише перемикають активний стан (розділів тут немає). */
export function AnchorTabsDemo() {
  const [active, setActive] = useState('demo-brakes');
  return (
    <div className="border-b border-line py-2">
      <AnchorTabs label="Приклад табів" items={items} activeId={active} onSelect={setActive} />
    </div>
  );
}
