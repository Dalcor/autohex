'use client';

import { CircleCheck } from 'lucide-react';
import { Toast } from 'radix-ui';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Icon } from './icon';

/** Скільки тост лишається на екрані (docs/spec.md, M5 «Стани»: 4 с). */
export const TOAST_DURATION_MS = 4000;

type ToastItem = { id: number; message: string };

const ToastContext = createContext<((message: string) => void) | null>(null);

/**
 * Тости (Radix Toast): коротке підтвердження дії без затемнення екрана — «Статус змінено: Підтверджена».
 * Темна смуга з галочкою: на 360 px — на всю ширину внизу, на десктопі — у правому нижньому куті.
 * Скрінрідер читає текст (role="status"); свайп чи Escape закривають тост.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const show = useCallback((message: string) => {
    // Новий тост замінює попередній: два «Статус змінено» поспіль не мають стояти стосом.
    setItems([{ id: Date.now() + Math.random(), message }]);
  }, []);
  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      <Toast.Provider duration={TOAST_DURATION_MS} swipeDirection="down" label="Сповіщення">
        {children}
        {items.map((t) => (
          <Toast.Root
            key={t.id}
            type="foreground"
            onOpenChange={(open) => {
              if (!open) setItems((list) => list.filter((x) => x.id !== t.id));
            }}
            className="on-dark flex items-center gap-2 rounded-md border border-ink bg-ink px-4 py-4 text-paper data-[swipe=move]:translate-y-[var(--radix-toast-swipe-move-y)] data-[state=closed]:opacity-0 transition-opacity duration-150 ease-out"
          >
            <Icon icon={CircleCheck} className="text-accent" />
            <Toast.Title className="font-semibold">{t.message}</Toast.Title>
          </Toast.Root>
        ))}
        <Toast.Viewport className="fixed inset-x-0 bottom-0 z-50 flex flex-col gap-2 p-4 outline-none sm:left-auto sm:w-96 sm:p-6" />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

/** Показати тост: `const toast = useToast(); toast('Статус змінено: Підтверджена')`. */
export function useToast(): (message: string) => void {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast працює лише всередині ToastProvider');
  return show;
}
