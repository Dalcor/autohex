import { Skeleton } from '@/components/ui/skeleton';

/**
 * Скелетон майстра за структурою кроку: «Крок N з 5», шкала, заголовок, три рядки вибору, панель з кнопкою;
 * праворуч на десктопі — «Ваш запис». Поки читається стан і перевіряються параметри посилання.
 */
export function WizardSkeleton() {
  return (
    <main
      aria-busy
      data-testid="wizard-skeleton"
      className="mx-auto w-full max-w-page flex-1 px-4 pt-6 sm:px-6 lg:px-12 lg:pt-12 xl:px-0"
    >
      <span className="sr-only">Завантажуємо запис…</span>
      <div aria-hidden className="lg:grid lg:grid-cols-12 lg:gap-6">
        <div className="flex flex-col lg:col-span-8">
          <Skeleton className="h-5 w-24" />
          <div className="mt-2 grid grid-cols-5 gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-1" />
            ))}
          </div>
          <Skeleton className="mt-4 h-9 w-56 lg:h-12" />
          <div className="mt-6 grid gap-2 lg:mt-8">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-4 rounded-md border-2 border-line bg-surface p-4">
                <Skeleton className="mt-1 size-5 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-5 w-64 max-w-full" />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 flex gap-2 border-t border-line py-4">
            <Skeleton className="h-14 flex-1 rounded-md sm:w-40 sm:flex-none" />
          </div>
        </div>
        <div className="hidden lg:col-span-4 lg:block">
          <Skeleton className="h-96 rounded-lg" />
        </div>
      </div>
    </main>
  );
}
