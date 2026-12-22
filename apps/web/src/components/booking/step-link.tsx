'use client';

import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { goToStep, stepUrl, type StepId } from '@/lib/booking/steps';

/**
 * Посилання на крок майстра: звичайний `<a href>` (відкривається в новій вкладці, видно адресу),
 * а звичайний клік перемикає крок на клієнті, без запиту до сервера (D-324).
 */
export function StepLink({
  step,
  onClick,
  ...props
}: { step: StepId } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    goToStep(step);
  };
  return <a href={stepUrl(step)} onClick={handle} {...props} />;
}
