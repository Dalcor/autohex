import type { PrismaClient } from '../generated/prisma/client';

type DayHours = readonly [opensAt: string, closesAt: string] | null;

/** Графік пн…нд (індекс 0 = пн). null — вихідний. */
type Week = readonly [DayHours, DayHours, DayHours, DayHours, DayHours, DayHours, DayHours];

export type BranchSeed = {
  slug: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  lat: number;
  lng: number;
  sortOrder: number;
  week: Week;
};

const obolonDay = ['08:00', '19:00'] as const;
const pozniakyDay = ['09:00', '20:00'] as const;
const teremkyDay = ['08:00', '18:00'] as const;

/**
 * Демо-філії (docs/spec.md, M2 «Сид»). Адреси й телефони вигадані (D-014), власник замінить на реальні.
 * Адреса — без міста: місто окремим полем `city` (D-201).
 */
export const branchSeeds: readonly BranchSeed[] = [
  {
    slug: 'obolon',
    name: 'AutoHex Оболонь',
    address: 'просп. Степана Бандери, 15',
    phone: '+380443341290',
    email: 'obolon@autohex.local',
    lat: 50.4889,
    lng: 30.4987,
    sortOrder: 1,
    week: [obolonDay, obolonDay, obolonDay, obolonDay, obolonDay, obolonDay, null],
  },
  {
    slug: 'pozniaky',
    name: 'AutoHex Позняки',
    address: 'вул. Здолбунівська, 7',
    phone: '+380443341291',
    email: 'pozniaky@autohex.local',
    lat: 50.3986,
    lng: 30.6371,
    sortOrder: 2,
    week: [
      pozniakyDay,
      pozniakyDay,
      pozniakyDay,
      pozniakyDay,
      pozniakyDay,
      pozniakyDay,
      pozniakyDay,
    ],
  },
  {
    slug: 'teremky',
    name: 'AutoHex Теремки',
    address: 'просп. Академіка Глушкова, 40',
    phone: '+380443341292',
    email: 'teremky@autohex.local',
    lat: 50.3757,
    lng: 30.4612,
    sortOrder: 3,
    week: [teremkyDay, teremkyDay, teremkyDay, teremkyDay, teremkyDay, ['09:00', '15:00'], null],
  },
];

/** Філії і графік на всі 7 днів. Ідемпотентно: upsert за slug і (branchId, weekday). */
export async function seedBranches(prisma: PrismaClient): Promise<void> {
  for (const { week, ...data } of branchSeeds) {
    const branch = await prisma.branch.upsert({
      where: { slug: data.slug },
      create: data,
      update: data,
    });
    for (const [i, day] of week.entries()) {
      const weekday = i + 1;
      const hours = { opensAt: day?.[0] ?? null, closesAt: day?.[1] ?? null };
      await prisma.branchHours.upsert({
        where: { branchId_weekday: { branchId: branch.id, weekday } },
        create: { branchId: branch.id, weekday, ...hours },
        update: hours,
      });
    }
  }
}
