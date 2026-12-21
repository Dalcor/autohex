import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { Icon } from './icon';

/** Id підказки/помилки поля для aria-describedby. */
export function describedById(id: string, error?: string, hint?: string): string | undefined {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

/** Підпис над полем; необов’язкові поля позначені словами, а не зірочкою (docs/design.md, 4). */
export function FieldLabel({
  htmlFor,
  id,
  optional,
  children,
}: {
  htmlFor?: string;
  id?: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} id={id} className="text-base font-semibold">
      {children}
      {optional && <span className="font-normal text-ink-muted"> (необов’язково)</span>}
    </label>
  );
}

/** Помилка замінює підказку під полем: червоний текст з іконкою. */
export function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error) {
    return (
      <p id={`${id}-error`} className="flex items-start gap-1 text-sm font-medium text-danger">
        <Icon icon={AlertCircle} size="sm" className="mt-0.5" />
        {error}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={`${id}-hint`} className="text-sm text-ink-muted">
        {hint}
      </p>
    );
  }
  return null;
}
