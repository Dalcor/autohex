import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('за замовчуванням має type="button" і мінімальну висоту 48 px (min-h-12)', () => {
    render(<Button>Записатися</Button>);
    const btn = screen.getByRole('button', { name: 'Записатися' });
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn.className).toContain('min-h-12');
  });

  it('у стані loading неактивна (aria-disabled), aria-busy, показує «Надсилаємо…» і ігнорує натискання', () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" loading onClick={onClick}>
          Підтвердити запис
        </Button>
      </form>,
    );
    const btn = screen.getByRole('button', { name: 'Надсилаємо…' });
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(btn).toHaveAttribute('aria-busy', 'true');
    // Без атрибута disabled: фокус лишається на кнопці посеред запиту.
    expect(btn).not.toHaveAttribute('disabled');
    btn.focus();
    expect(btn).toHaveFocus();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('disabled — справжній атрибут disabled', () => {
    render(<Button disabled>Далі</Button>);
    expect(screen.getByRole('button', { name: 'Далі' })).toBeDisabled();
  });
});
