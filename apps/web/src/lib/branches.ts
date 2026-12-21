import {
  kyivClock,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
  type BranchHours,
  type BranchList,
} from '@autohex/contracts';
import { apiFetch } from './api';

/** Один ключ кешу для всіх блоків з філіями: герой, секція головної, /branches, підвал. */
export const branchesQueryKey = ['branches'] as const;

/** Запит списку філій у браузері (TanStack Query). На сервері ті самі дані кладе prefetchBranches. */
export const branchesQuery = {
  queryKey: branchesQueryKey,
  queryFn: () => apiFetch<BranchList>('/branches'),
};

/** Текст помилки блоків з філіями (з контекстом, скіл ui-states). */
export const BRANCHES_LOAD_ERROR = 'Не вдалося завантажити філії. Спробуйте ще раз.';

/** Порожній стан (docs/spec.md, M2 «Стани»). */
export const BRANCHES_EMPTY = 'Філії скоро з’являться.';

/** Помилка тихого рядка районів у герої (design-r1, п. 3): коротко, з текстовою кнопкою «Оновити». */
export const HERO_BRANCHES_ERROR = 'Не вдалося завантажити адреси філій.';

/** Помилка блоку телефонів у підвалі. */
export const FOOTER_BRANCHES_ERROR = 'Не вдалося завантажити телефони філій. Спробуйте ще раз.';

/** Район для коротких підписів: «AutoHex Оболонь» → «Оболонь» (D-204). */
export function branchDistrict(name: string): string {
  return name.replace(/^AutoHex\s+/u, '');
}

/** +380443341290 → «044 334 12 90». Інші формати — як є. */
export function formatPhone(e164: string): string {
  const m = /^\+38(0\d{2})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  return m ? `${m[1]} ${m[2]} ${m[3]} ${m[4]}` : e164;
}

export function phoneHref(e164: string): string {
  return `tel:${e164}`;
}

function dayHours(h: BranchHours | undefined): string | null {
  return h?.opensAt && h.closesAt ? `${h.opensAt}–${h.closesAt}` : null;
}

/**
 * Графік тижня одним рядком: сусідні дні з однаковими годинами — діапазоном.
 * «пн–сб 08:00–19:00, нд — вихідний», «щодня 09:00–20:00».
 */
export function formatWeekHours(hours: readonly BranchHours[]): string {
  const byDay = new Map(hours.map((h) => [h.weekday, h]));
  const days = [1, 2, 3, 4, 5, 6, 7].map((d) => dayHours(byDay.get(d)));
  if (days[0] && days.every((d) => d === days[0])) return `щодня ${days[0]}`;

  const groups: { from: number; to: number; value: string | null }[] = [];
  days.forEach((value, i) => {
    const last = groups.at(-1);
    if (last && last.value === value) last.to = i + 1;
    else groups.push({ from: i + 1, to: i + 1, value });
  });
  return groups
    .map((g) => {
      const span =
        g.from === g.to ? WEEKDAY_SHORT[g.from] : `${WEEKDAY_SHORT[g.from]}–${WEEKDAY_SHORT[g.to]}`;
      return g.value ? `${span} ${g.value}` : `${span} — вихідний`;
    })
    .join(', ');
}

/** Графік по днях для розкривного списку: «Понеділок» / «08:00–19:00» або «вихідний». */
export function weekSchedule(
  hours: readonly BranchHours[],
): { weekday: number; day: string; hours: string }[] {
  const byDay = new Map(hours.map((h) => [h.weekday, h]));
  return [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    day: WEEKDAY_NAMES[weekday] ?? '',
    hours: dayHours(byDay.get(weekday)) ?? 'вихідний',
  }));
}

/** День тижня в Києві (1 = пн … 7 = нд) — щоб виділити «сьогодні» в графіку. */
export function kyivWeekday(now: Date): number {
  return kyivClock(now).weekday;
}

/**
 * Статус з API для показу: нерозривний пробіл між «о»/«до» і часом, щоб «о» не висіла в кінці рядка
 * («Зачинено, відкриється завтра о / 08:00»).
 */
export function statusLabel(todayLabel: string): string {
  return todayLabel.replace(/ (о|до) (\d{2}:\d{2})/gu, ' $1\u00a0$2');
}
