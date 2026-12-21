import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('за замовчуванням має type="button" і мінімальну висоту 48 px (min-h-12)', () => {
    render(<Button>Записатися</Button>);
    const btn = screen.getByRole('button', { name: 'Записатися' });
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn.className).toContain('min-h-12');
  });

  it('у стані loading неактивна, aria-busy і показує «Надсилаємо…»', () => {
    render(<Button loading>Підтвердити запис</Button>);
    const btn = screen.getByRole('button', { name: 'Надсилаємо…' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });
});
