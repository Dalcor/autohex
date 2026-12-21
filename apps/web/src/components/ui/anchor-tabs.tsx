'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { cn } from '@/lib/cn';

export type AnchorTabItem = { id: string; label: string };

type AnchorTabsProps = {
  items: AnchorTabItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  /** Назва навігації для читачів екрана: «Категорії послуг». */
  label: string;
  className?: string;
};

/**
 * Таби-якорі до розділів сторінки (категорії прайсу). На мобільному стрічка гортається вбік,
 * активний таб — заливка акцентом і `aria-current`, і він завжди лишається видимим у стрічці.
 * Самі таби — посилання `#id`: без JS працюють як звичайні якорі.
 */
export function AnchorTabs({ items, activeId, onSelect, label, className }: AnchorTabsProps) {
  const listRef = useRef<HTMLUListElement>(null);

  // Активний таб — посередині стрічки, щоб було видно й сусідні (прокрутка лише стрічки, не сторінки).
  useEffect(() => {
    const list = listRef.current;
    const tab = activeId ? list?.querySelector<HTMLElement>(`[data-tab="${activeId}"]`) : null;
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const left = tab.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollLeft += left - (list.clientWidth - tab.offsetWidth) / 2;
  }, [activeId]);

  return (
    <nav aria-label={label} className={className}>
      <ul
        ref={listRef}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0"
      >
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id} className="shrink-0" data-tab={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={active ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onSelect(item.id);
                }}
                className={cn(
                  'flex min-h-12 items-center rounded-md px-4 font-semibold whitespace-nowrap',
                  'transition-colors duration-150 ease-out',
                  active ? 'bg-accent text-ink' : 'text-ink hover:bg-surface',
                )}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Запас під липку шапку й таби: розділ «поточний», коли його верх піднявся до низу табів. */
const SPY_TOLERANCE = 24;

/**
 * Який розділ зараз читають (scroll-spy) і перехід до розділу по табу.
 * `stickyRef` — елемент з табами: розділ активний, коли його верх дійшов до низу табів.
 * Після кліку активний таб не «перескакує» на проміжні розділи, поки сторінка прокручується.
 */
export function useAnchorSpy(ids: string[], stickyRef: RefObject<HTMLElement | null>) {
  const [activeId, setActiveId] = useState<string | null>(ids[0] ?? null);
  const lockUntil = useRef(0);
  const key = ids.join('|');

  useEffect(() => {
    if (!ids.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (Date.now() < lockUntil.current) return;
      const line = (stickyRef.current?.getBoundingClientRect().bottom ?? 0) + SPY_TOLERANCE;
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      let current = ids[0] ?? null;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      if (atBottom && window.scrollY > 0) current = ids[ids.length - 1] ?? current;
      setActiveId(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const unlock = () => {
      lockUntil.current = 0;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scrollend', unlock);
    // Браузер міг відновити прокрутку (перезавантаження, «Назад») — активний таб одразу за позицією.
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scrollend', unlock);
      if (frame) cancelAnimationFrame(frame);
    };
    // ids порівнюємо за вмістом (key), а не за посиланням на масив.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, stickyRef]);

  const select = useCallback((id: string, opts: { instant?: boolean } = {}) => {
    const el = document.getElementById(id);
    setActiveId(id);
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Блокуємо scroll-spy до кінця прокрутки (scrollend), з запасом на браузери без цієї події.
    lockUntil.current = Date.now() + 1500;
    el.scrollIntoView({ behavior: opts.instant || reduce ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', `#${id}`);
  }, []);

  // Поки розділи не завантажені, activeId може бути null або застарілим — тоді активний перший.
  const current = activeId && ids.includes(activeId) ? activeId : (ids[0] ?? null);
  return { activeId: current, select };
}
