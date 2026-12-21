'use client';

import type { Branch, Service } from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useServices } from '@/components/services/use-services';
import { branchesQuery } from '@/lib/branches';
import { useBookingDraft } from '@/lib/booking/store';

/** Обрані філія і послуги як об’єкти з API (той самий кеш, що в кроках майстра). */
export function useDraftData(): {
  branch: Branch | undefined;
  services: Service[];
  catalog: Service[];
} {
  const branchSlug = useBookingDraft((s) => s.branchSlug);
  const serviceSlugs = useBookingDraft((s) => s.serviceSlugs);
  const branches = useQuery(branchesQuery);
  const servicesQuery = useServices();
  const catalog = useMemo(
    () => servicesQuery.data?.categories.flatMap((c) => c.services) ?? [],
    [servicesQuery.data],
  );
  const services = useMemo(
    () => catalog.filter((s) => serviceSlugs.includes(s.slug)),
    [catalog, serviceSlugs],
  );
  return { branch: branches.data?.find((b) => b.slug === branchSlug), services, catalog };
}
