import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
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

describe('ConfirmDialog', () => {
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
