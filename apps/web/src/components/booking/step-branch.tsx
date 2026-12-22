'use client';

import { useQuery } from '@tanstack/react-query';
import Image, { getImageProps } from 'next/image';
import { useState } from 'react';
import { BranchStatus } from '@/components/branches/branch-row';
import { BranchesEmpty } from '@/components/branches/branches-list';
import { QueryView } from '@/components/ui/query-view';
import { Skeleton } from '@/components/ui/skeleton';
import { branchPhoto, type BranchPhoto } from '@/lib/branch-photos';
import { BRANCHES_LOAD_ERROR, branchesQuery, formatWeekHours } from '@/lib/branches';
import { useBookingDraft } from '@/lib/booking/store';
import { selectionSummary } from '@/lib/booking/totals';
import { cn } from '@/lib/cn';
import { WizardBar } from './wizard-bar';
import type { StepProps } from './step-props';
import { CallInstead } from './call-instead';
import { useDraftData } from './use-draft-data';

/* Розміри фото задано і шириною, і висотою, тло bg-line — місце фото видно під час завантаження і при помилці (e2e-r1 P3, P4). */

/** Прозорий GIF 1×1 у data-URI: на телефоні <picture> бере його замість фото — жодного запиту. */
const BLANK_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * Мініатюра 128×96 у картці на ≥640 (D-721): у першому екрані, тому eager. На телефоні <picture> вибирає BLANK_GIF
 * (media `width < 40rem` — той самий брейкпоінт, що й Tailwind `sm`), тож eager не тягне три приховані фото; сам <picture> там display:none.
 */
function BranchThumb({ photo, slug }: { photo: BranchPhoto; slug: string }) {
  // alt — окремо від спреду: jsx-a11y бачить лише явний alt, а дублювати його не треба.
  const {
    props: { alt, ...imgProps },
  } = getImageProps({
    src: photo.src,
    alt: photo.alt,
    width: photo.width,
    height: photo.height,
    loading: 'eager',
    sizes: '128px',
  });
  return (
    <picture className="hidden shrink-0 self-start sm:block">
      <source media="(width < 40rem)" srcSet={BLANK_GIF} />
      <img
        {...imgProps}
        alt={alt}
        data-testid={`branch-option-photo-${slug}`}
        className="aspect-[4/3] h-24 w-32 overflow-hidden rounded-md bg-line object-cover"
      />
    </picture>
  );
}

/** Скелетон карток: на ≥640 — з місцем під фото 128×96, на телефоні фото в невибраних картках немає (D-721). */
function BranchOptionsSkeleton() {
  return (
    <div aria-hidden data-testid="branch-options-skeleton" className="grid gap-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-4 rounded-md border-2 border-line bg-surface p-4">
          <Skeleton className="mt-1 size-5 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-6 w-48 max-w-full" />
            <Skeleton className="h-5 w-64 max-w-full" />
            <Skeleton className="h-5 w-40 max-w-full" />
          </div>
          <Skeleton className="hidden aspect-[4/3] w-32 shrink-0 self-start rounded-md sm:block" />
        </div>
      ))}
    </div>
  );
}

/**
 * Крок 1 «Філія»: радіокартки з адресою, статусом на сьогодні, графіком і фото філії (docs/spec.md, M3; D-721).
 * Фото — поза <label>, щоб alt не дописувався до назви радіокнопки; клік по фото все одно обирає філію
 * (label розтягнуто на всю картку через ::after; радіокнопка — над цим шаром). На телефоні фото видно лише в обраній картці — під текстом.
 */
export function StepBranch({ onNext }: StepProps) {
  const query = useQuery(branchesQuery);
  const branchSlug = useBookingDraft((s) => s.branchSlug);
  const setBranch = useBookingDraft((s) => s.setBranch);
  const [error, setError] = useState<string | null>(null);
  // Послуги вже обрані з посилання (/services, симптом): показуємо їх у панелі одразу (F-01, крок 5).
  const { services: chosenServices, servicesState } = useDraftData();
  const serviceCount = useBookingDraft((s) => s.serviceSlugs.length);
  // Підсумок лише з повними даними: поки каталог вантажиться чи не вдався, суми не показуємо.
  const summary =
    servicesState.status === 'ok' && chosenServices.length === serviceCount
      ? selectionSummary(chosenServices)
      : null;

  return (
    <>
      <QueryView
        query={query}
        skeleton={<BranchOptionsSkeleton />}
        isEmpty={(list) => list.length === 0}
        empty={<BranchesEmpty />}
        errorMessage={BRANCHES_LOAD_ERROR}
        errorActions={<CallInstead />}
      >
        {(branches) => (
          <fieldset>
            <legend className="sr-only">Оберіть філію</legend>
            <div className="grid gap-2">
              {branches.map((b) => {
                const active = branchSlug === b.slug;
                const photo = branchPhoto(b.slug);
                return (
                  <div
                    key={b.slug}
                    data-testid={`branch-option-${b.slug}`}
                    className={cn(
                      'relative flex flex-col gap-4 rounded-md border-2 bg-surface p-4 sm:flex-row',
                      'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
                      active ? 'border-ink' : 'border-line-strong hover:border-ink',
                    )}
                  >
                    <label className="flex flex-1 cursor-pointer gap-4 after:absolute after:inset-0 after:content-['']">
                      {/* Власний контур радіо прибрано: фокус показує вся картка (has-[:focus-visible]). */}
                      <input
                        type="radio"
                        name="branch"
                        value={b.slug}
                        checked={active}
                        onChange={() => {
                          setBranch(b.slug);
                          setError(null);
                        }}
                        className="relative z-10 mt-1 size-5 shrink-0 accent-ink focus-visible:outline-none"
                      />
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="text-lg font-semibold">{b.name}</span>
                        <span>{b.address}</span>
                        <BranchStatus branch={b} />
                        <span className="text-sm text-ink-muted">{formatWeekHours(b.hours)}</span>
                      </span>
                    </label>
                    {photo && <BranchThumb photo={photo} slug={b.slug} />}
                    {photo && active && (
                      // Телефон: фото лише обраної філії, під текстом. Рендериться після вибору, тож до вибору
                      // запитів немає; на ≥640 воно display:none і lazy — не вантажиться (там є мініатюра).
                      <Image
                        src={photo.src}
                        alt={photo.alt}
                        width={photo.width}
                        height={photo.height}
                        loading="lazy"
                        sizes="192px"
                        data-testid={`branch-option-photo-chosen-${b.slug}`}
                        className="ml-9 aspect-[4/3] h-36 w-48 max-w-[calc(100%-2.25rem)] overflow-hidden rounded-md bg-line object-cover sm:hidden"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}
      </QueryView>
      <WizardBar
        summary={
          summary && (
            <p data-testid="services-summary" className="font-semibold">
              {summary}
            </p>
          )
        }
        error={error}
        primaryDisabled={query.isError}
        onPrimary={() => (branchSlug ? onNext() : setError('Оберіть філію.'))}
      />
    </>
  );
}
