import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingWizard } from '@/components/booking/booking-wizard';
import { WizardSkeleton } from '@/components/booking/wizard-skeleton';
import { SiteHeader } from '@/components/site/site-header';

export const metadata: Metadata = {
  title: 'Запис на ремонт',
  description:
    'Онлайн-запис в AutoHex без реєстрації: філія, послуги з цінами, вільний час на 30 днів уперед.',
};

/**
 * /booking — майстер запису (docs/spec.md, M3). Без підвалу: клієнт зосереджений на записі,
 * а головна дія кроку завжди внизу екрана (D-305).
 */
export default function BookingPage() {
  return (
    <>
      <SiteHeader bookingCta={false} />
      <Suspense fallback={<WizardSkeleton />}>
        <BookingWizard />
      </Suspense>
    </>
  );
}
