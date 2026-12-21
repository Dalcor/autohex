'use client';

import type { BookingDetailsInput } from '@autohex/contracts';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const emptyDetails = (): BookingDetailsInput => ({
  customer: { name: '', phone: '', email: '' },
  car: { make: '', model: '', year: '', plate: '' },
  comment: '',
  consent: false,
  website: '',
});

/** Повідомлення на кроці «Дата і час»: слот з посилання зайнятий або 409 на «Перевірці» (AC-M3-06). */
export type SlotNotice = {
  message: string;
  /** Час, який не вдався: підсвічуються найближчі вільні після нього. */
  after: string | null;
};

export type BookingDraft = {
  branchSlug: string | null;
  serviceSlugs: string[];
  startsAt: string | null;
  /** День, відкритий на кроці «Дата і час» (YYYY-MM-DD). */
  day: string | null;
  details: BookingDetailsInput;
  /** Ключ ідемпотентності поточної спроби (AC-M3-12): той самий для повторів, новий після зміни часу. */
  idempotencyKey: string | null;
  notice: SlotNotice | null;
};

type Actions = {
  /** Новий запис: усе з нуля, плюс те, що прийшло з посилання. */
  startFresh: (init: Partial<BookingDraft>) => void;
  setBranch: (slug: string) => void;
  toggleService: (slug: string) => void;
  setServices: (slugs: string[]) => void;
  setSlot: (startsAt: string | null) => void;
  setDay: (day: string) => void;
  setDetails: (details: BookingDetailsInput) => void;
  setNotice: (notice: SlotNotice | null) => void;
  ensureIdempotencyKey: () => string;
  reset: () => void;
};

const initial = (): BookingDraft => ({
  branchSlug: null,
  serviceSlugs: [],
  startsAt: null,
  day: null,
  details: emptyDetails(),
  idempotencyKey: null,
  notice: null,
});

function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export const BOOKING_STORAGE_KEY = 'autohex-booking';

/**
 * Стан майстра запису (docs/spec.md, M3): Zustand з `persist` у sessionStorage — повернення назад
 * і перезавантаження не губить дані; після успіху стан очищується. `skipHydration`: стан читається
 * зі сховища лише в браузері (BookingWizard викликає `rehydrate`), щоб SSR не розходився з клієнтом.
 */
export const useBookingDraft = create<BookingDraft & Actions>()(
  persist(
    (set, get) => ({
      ...initial(),
      startFresh: (init) => set({ ...initial(), ...init }),
      setBranch: (slug) =>
        set((s) =>
          s.branchSlug === slug
            ? s
            : { branchSlug: slug, startsAt: null, day: null, notice: null, idempotencyKey: null },
        ),
      toggleService: (slug) =>
        set((s) => ({
          serviceSlugs: s.serviceSlugs.includes(slug)
            ? s.serviceSlugs.filter((x) => x !== slug)
            : [...s.serviceSlugs, slug],
          idempotencyKey: null,
        })),
      setServices: (slugs) => set({ serviceSlugs: slugs, idempotencyKey: null }),
      setSlot: (startsAt) => set({ startsAt, idempotencyKey: null }),
      setDay: (day) => set({ day }),
      setDetails: (details) => set({ details, idempotencyKey: null }),
      setNotice: (notice) => set({ notice }),
      ensureIdempotencyKey: () => {
        const current = get().idempotencyKey;
        if (current) return current;
        const key = newKey();
        set({ idempotencyKey: key });
        return key;
      },
      reset: () => set(initial()),
    }),
    {
      name: BOOKING_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
      partialize: ({
        branchSlug,
        serviceSlugs,
        startsAt,
        day,
        details,
        idempotencyKey,
        notice,
      }) => ({
        branchSlug,
        serviceSlugs,
        startsAt,
        day,
        details,
        idempotencyKey,
        notice,
      }),
    },
  ),
);
