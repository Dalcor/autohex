import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingSuccess, SuccessPageSkeleton } from '@/components/booking/booking-success';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';

export const metadata: Metadata = {
  title: 'Ви записані',
  robots: { index: false },
};

/** /booking/success?token=… — підтвердження запису (docs/spec.md, M3). */
export default function BookingSuccessPage() {
  return (
    <>
      <SiteHeader bookingCta={false} />
      <Suspense fallback={<SuccessPageSkeleton />}>
        <BookingSuccess />
      </Suspense>
      <SiteFooter quietBooking />
    </>
  );
}
