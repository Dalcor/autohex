import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from './confirm-dialog';

function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Скасувати
      </button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Скасувати заявку AH-1?"
        description="Час звільниться для запису на сайті."
        confirmLabel="Скасувати заявку"
        cancelLabel="Не скасовувати"
        onConfirm={() => setOpen(false)}
      />
    </>
  );
}

/** Як «Скасувати» в заявці: після підтвердження кнопки-відкривача більше немає. */
function DemoRemovesOpener() {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        Статус
      </h2>
      {!done && (
        <button type="button" onClick={() => setOpen(true)}>
          Скасувати
        </button>
      )}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Скасувати заявку AH-1?"
        description="Час звільниться для запису на сайті."
        confirmLabel="Скасувати заявку"
        cancelLabel="Не скасовувати"
        onConfirm={() => {
          setOpen(false);
          setDone(true);
        }}
        fallbackFocus={heading}
      />
    </>
  );
}

describe('ConfirmDialog', () => {
  it('після підтвердження, коли відкривача вже немає, фокус іде на запасну ціль (заголовок розділу)', async () => {
    render(<DemoRemovesOpener />);
    const opener = screen.getByRole('button', { name: 'Скасувати' });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати заявку' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Статус' })).toHaveFocus());
  });

  it('після Escape і «Не скасовувати» фокус повертається на кнопку, що відкрила діалог (WCAG 2.4.3)', async () => {
    render(<Demo />);
    const opener = screen.getByRole('button', { name: 'Скасувати' });

    opener.focus();
    fireEvent.click(opener);
    const cancel = await screen.findByRole('button', { name: 'Не скасовувати' });
    await waitFor(() => expect(cancel).toHaveFocus());
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());

    fireEvent.click(opener);
    fireEvent.click(await screen.findByRole('button', { name: 'Не скасовувати' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
