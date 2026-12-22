'use client';

import {
  DAY_STRIP_DAYS,
  formatDateKey,
  formatKyivDateTime,
  formatKyivTime,
  kyivDateKey,
  MONTHS_GENITIVE,
  nearestFreeSlots,
  WEEKDAY_SHORT,
  weekdayOfDateKey,
  type SlotDay,
} from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Phone } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { loadErrorMessage } from '@/lib/api';
import { formatPhone, phoneHref } from '@/lib/branches';
import { useBookingDraft } from '@/lib/booking/store';
import { cn } from '@/lib/cn';
import { contactPhone } from '@/lib/site';
import { nextDateWithSlots, SLOTS_LOAD_ERROR, slotsQuery } from '@/lib/slots';
import type { StepProps } from './step-props';
import { CallInstead } from './call-instead';
import { useDraftData } from './use-draft-data';
import { WizardBar } from './wizard-bar';

const MONTHS_NOMINATIVE = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
] as const;

const hasFree = (d: SlotDay) => d.slots.some((s) => s.available);
const dayNumber = (date: string) => Number(date.slice(8, 10));

/** Підпис під числом у стрічці: вихідний важливіший за «немає місць», а це — за «сьогодні». */
function dayNote(d: SlotDay, isToday: boolean): string | null {
  if (!d.isWorkingDay) return 'вихідний';
  if (!hasFree(d)) return 'немає місць';
  return isToday ? 'сьогодні' : null;
}

/** Стрічка з 14 днів: горизонтальний скрол на мобільному; вихідні неактивні з підписом (AC-M3-08). */
function DayStrip({
  days,
  selected,
  onSelect,
}: {
  days: SlotDay[];
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul aria-label="Дата" className="flex gap-2 pb-2">
        {days.map((d, i) => {
          const active = d.date === selected;
          const note = dayNote(d, i === 0);
          return (
            // flex: усі дні однакової висоти, навіть коли «немає місць» переноситься на другий рядок.
            <li key={d.date} className="flex">
              <button
                type="button"
                data-testid={`day-${d.date}`}
                disabled={!d.isWorkingDay}
                aria-pressed={active}
                onClick={() => onSelect(d.date)}
                className={cn(
                  // relative: sr-only-підписи (absolute) лишаються всередині стрічки, а не розширюють сторінку.
                  'relative flex min-h-20 w-22 shrink-0 flex-col items-center justify-start rounded-md border-2 px-2 pt-2 pb-2 transition-colors sm:w-20',
                  active
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line-strong bg-surface hover:border-ink',
                  'disabled:cursor-not-allowed disabled:border-line disabled:bg-paper disabled:text-ink-muted disabled:hover:border-line',
                )}
              >
                {/* Назва кнопки — з видимого тексту (а не aria-label, що розходився б з ним, WCAG 2.5.3);
                    місяць і коми — лише для скрінрідера: «чт, 14 січня, сьогодні». */}
                <span className="text-sm">{WEEKDAY_SHORT[weekdayOfDateKey(d.date)]}</span>
                <span className="text-xl font-bold">
                  <span className="sr-only">, </span>
                  {dayNumber(d.date)}
                  <span className="sr-only">
                    {' '}
                    {MONTHS_GENITIVE[Number(d.date.slice(5, 7)) - 1]}
                  </span>
                </span>
                <span
                  className={cn(
                    'text-sm leading-tight',
                    active ? 'text-paper/80' : 'text-ink-muted',
                    !note && 'invisible',
                  )}
                >
                  {note && <span className="sr-only">, </span>}
                  {note ?? 'день'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** «Інші дати»: календар до +30 днів, по місяцях, тиждень з понеділка. */
function OtherDates({
  days,
  selected,
  onSelect,
}: {
  days: SlotDay[];
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const months = useMemo(() => {
    const groups: { key: string; days: SlotDay[] }[] = [];
    for (const d of days) {
      const key = d.date.slice(0, 7);
      const last = groups.at(-1);
      if (last?.key === key) last.days.push(d);
      else groups.push({ key, days: [d] });
    }
    return groups;
  }, [days]);

  return (
    <div
      data-testid="other-dates"
      // На < sm календар — на всю ширину вікна без рамки: 7 колонок × ≥ 48 px вміщуються лише так.
      className="-mx-4 flex flex-col gap-6 px-1 sm:mx-0 sm:rounded-md sm:border sm:border-line sm:bg-surface sm:p-4"
    >
      {months.map((m) => {
        const monthIndex = Number(m.key.slice(5, 7)) - 1;
        const first = m.days[0];
        const lead = first ? weekdayOfDateKey(first.date) - 1 : 0;
        return (
          <div key={m.key}>
            <h3 className="mb-2 px-3 font-semibold sm:px-0">
              {MONTHS_NOMINATIVE[monthIndex]} {m.key.slice(0, 4)}
            </h3>
            <div className="grid grid-cols-7 text-center sm:gap-2">
              {WEEKDAY_SHORT.slice(1).map((w) => (
                <span key={w} aria-hidden className="text-sm text-ink-muted">
                  {w}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`lead-${i}`} aria-hidden />
              ))}
              {m.days.map((d) => {
                const active = d.date === selected;
                const full = d.isWorkingDay && !hasFree(d);
                return (
                  <button
                    key={d.date}
                    type="button"
                    disabled={!d.isWorkingDay}
                    aria-pressed={active}
                    aria-label={`${formatDateKey(d.date)}${!d.isWorkingDay ? ', вихідний' : full ? ', немає місць' : ''}`}
                    onClick={() => onSelect(d.date)}
                    // Зона натискання — уся клітинка (≥ 48 px), видимий квадрат — усередині.
                    className="group flex min-h-12 items-center justify-center disabled:cursor-not-allowed"
                  >
                    <span
                      className={cn(
                        'flex size-10 items-center justify-center rounded-md border-2 font-semibold sm:size-full sm:min-h-12',
                        active
                          ? 'border-ink bg-ink text-paper'
                          : full
                            ? 'border-line bg-paper text-ink-muted line-through'
                            : 'border-line-strong group-hover:border-ink',
                        'group-disabled:border-transparent group-disabled:bg-transparent group-disabled:font-normal group-disabled:text-ink-muted',
                      )}
                    >
                      {dayNumber(d.date)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <p className="text-sm text-ink-muted">
        Записуємо на 30 днів уперед. Закреслені дні — без вільного часу.
      </p>
    </div>
  );
}

function TimeSkeleton() {
  return (
    <div aria-hidden data-testid="slots-skeleton" className="flex flex-col gap-6">
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-20 w-22 shrink-0 rounded-md sm:w-20" />
        ))}
      </div>
      <Skeleton className="h-6 w-56" />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {Array.from({ length: 12 }, (_, i) => (
          <Skeleton key={i} className="h-12 rounded-md" />
        ))}
      </div>
    </div>
  );
}

/**
 * Крок 3 «Дата і час» (docs/spec.md, M3): стрічка з 14 днів, «Інші дати» до +30, сітка лише вільних слотів
 * (по 3 в ряд на мобільному). Повний день — «На цей день місць немає» + найближча дата з місцями.
 * Після 409 на «Перевірці» — повідомлення і підсвічені найближчі вільні слоти (AC-M3-06).
 */
export function StepTime({ onNext, onBack }: StepProps) {
  const branchSlug = useBookingDraft((s) => s.branchSlug) ?? '';
  const startsAt = useBookingDraft((s) => s.startsAt);
  const day = useBookingDraft((s) => s.day);
  const notice = useBookingDraft((s) => s.notice);
  const setSlot = useBookingDraft((s) => s.setSlot);
  const setDay = useBookingDraft((s) => s.setDay);
  const setNotice = useBookingDraft((s) => s.setNotice);
  const { branch } = useDraftData();
  const query = useQuery(slotsQuery(branchSlug));
  const [showCalendar, setShowCalendar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const days = useMemo(() => query.data?.days ?? [], [query.data]);
  const highlight = useMemo(
    () => (notice?.after ? nearestFreeSlots(days, notice.after) : []),
    [days, notice],
  );

  // День за замовчуванням: день обраного часу, підсвіченого слоту або перший з вільними місцями.
  const fallbackDay = useMemo(() => {
    if (!days.length) return null;
    const pick = startsAt ?? highlight[0];
    if (pick) {
      const t = new Date(pick).getTime();
      const found = days.find((d) => d.slots.some((s) => new Date(s.startsAt).getTime() === t));
      if (found) return found.date;
    }
    return days.find(hasFree)?.date ?? days.find((d) => d.isWorkingDay)?.date ?? null;
  }, [days, startsAt, highlight]);
  const selectedDay = day && days.some((d) => d.date === day) ? day : fallbackDay;

  useEffect(() => {
    if (selectedDay && selectedDay !== day) setDay(selectedDay);
  }, [selectedDay, day, setDay]);

  const current = days.find((d) => d.date === selectedDay);
  const free = current?.slots.filter((s) => s.available) ?? [];
  const nextDate = selectedDay ? nextDateWithSlots(days, selectedDay) : null;
  const inStrip = days.slice(0, DAY_STRIP_DAYS);
  const noneFree = query.isSuccess && !days.some(hasFree);
  const selectedT = startsAt ? new Date(startsAt).getTime() : null;

  const selectDay = (date: string) => {
    setDay(date);
    setError(null);
  };
  const pickSlot = (iso: string) => {
    setSlot(iso);
    // Новий час обрано — повідомлення про зайнятий і підсвітка вже не потрібні.
    setNotice(null);
    setDay(kyivDateKey(new Date(iso)));
    setError(null);
  };
  const noticeDay = notice?.after ? kyivDateKey(new Date(notice.after)) : null;

  return (
    <>
      {notice && (
        // Найближчі вільні — кнопками прямо в повідомленні: на мобільному сітка часу нижче першого екрана.
        <div
          role="alert"
          className="mb-6 flex flex-col gap-4 rounded-md border border-danger/40 bg-surface p-4"
        >
          <p data-testid="slot-notice" className="flex items-start gap-2 font-medium">
            <Icon icon={AlertCircle} className="mt-0.5 text-danger" />
            {notice.message}
          </p>
          {highlight.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {highlight.map((iso) => (
                <Button key={iso} variant="secondary" onClick={() => pickSlot(iso)}>
                  Обрати{' '}
                  {kyivDateKey(new Date(iso)) === noticeDay
                    ? formatKyivTime(new Date(iso))
                    : formatKyivDateTime(new Date(iso))}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}

      {query.isPending ? (
        <TimeSkeleton />
      ) : query.isError ? (
        <InlineError
          message={loadErrorMessage(query.error, SLOTS_LOAD_ERROR)}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
          actions={
            <CallInstead
              phone={
                branch
                  ? { href: phoneHref(branch.phone), display: formatPhone(branch.phone) }
                  : undefined
              }
            />
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          <DayStrip days={inStrip} selected={selectedDay} onSelect={selectDay} />
          {/* Вільного часу немає на всі 30 днів — інші дати нічого не дадуть, лишається телефон нижче. */}
          {!noneFree && (
            <div>
              <Button
                variant="secondary"
                aria-expanded={showCalendar}
                onClick={() => setShowCalendar((v) => !v)}
              >
                {showCalendar ? 'Сховати календар' : 'Інші дати'}
              </Button>
            </div>
          )}
          {showCalendar && !noneFree && (
            <OtherDates
              days={days}
              selected={selectedDay}
              onSelect={(date) => {
                selectDay(date);
                setShowCalendar(false);
              }}
            />
          )}

          {current && (
            <section aria-labelledby="slots-title" className="flex flex-col gap-4">
              <h2 id="slots-title" className="text-xl font-bold">
                {formatDateKey(current.date)}
              </h2>
              {free.length > 0 ? (
                <ul
                  aria-label={`Вільний час, ${formatDateKey(current.date)}`}
                  className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6"
                >
                  {free.map((s) => {
                    const t = new Date(s.startsAt).getTime();
                    const active = t === selectedT;
                    const suggested = !active && highlight.some((h) => new Date(h).getTime() === t);
                    return (
                      <li key={s.startsAt}>
                        <button
                          type="button"
                          data-testid="slot"
                          data-suggested={suggested || undefined}
                          aria-pressed={active}
                          onClick={() => pickSlot(s.startsAt)}
                          className={cn(
                            'flex min-h-12 w-full items-center justify-center rounded-md border-2 text-lg font-semibold transition-colors',
                            active
                              ? 'border-ink bg-ink text-paper'
                              : suggested
                                ? // Найближчі вільні після 409 — рамкою, без заливки: жовтий лишається за «Далі».
                                  'border-ink bg-surface ring-2 ring-ink'
                                : 'border-line-strong bg-surface hover:border-ink',
                          )}
                        >
                          {formatKyivTime(new Date(s.startsAt))}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : nextDate ? (
                <EmptyState
                  message={`На цей день місць немає. Найближча дата з місцями — ${formatDateKey(nextDate)}.`}
                  action={
                    <Button variant="secondary" onClick={() => selectDay(nextDate)}>
                      Обрати {formatDateKey(nextDate)}
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  message="На найближчі 30 днів вільного часу немає. Зателефонуйте — підберемо час."
                  action={
                    <Button asChild variant="secondary">
                      <a href={branch ? phoneHref(branch.phone) : contactPhone.href}>
                        <Phone aria-hidden className="size-5" />
                        {branch ? formatPhone(branch.phone) : contactPhone.display}
                      </a>
                    </Button>
                  }
                />
              )}
            </section>
          )}
        </div>
      )}

      <WizardBar
        summary={
          startsAt ? (
            <p data-testid="time-summary" className="font-semibold">
              {branch ? `${branch.name}, ` : ''}
              {formatKyivDateTime(new Date(startsAt))}
            </p>
          ) : (
            <p className="text-ink-muted">
              {branch ? `${branch.name}. ` : ''}Оберіть день і час приїзду.
            </p>
          )
        }
        error={error}
        onBack={onBack}
        primaryDisabled={query.isError || noneFree}
        onPrimary={() => (startsAt ? onNext() : setError('Оберіть час приїзду.'))}
      />
    </>
  );
}
