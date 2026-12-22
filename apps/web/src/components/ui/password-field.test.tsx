import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PasswordField } from './password-field';

describe('PasswordField', () => {
  it('кнопка «Показати пароль» 48×48 перемикає видимість і підпис', () => {
    render(<PasswordField label="Пароль" defaultValue="secret" />);
    const input = screen.getByLabelText('Пароль');
    expect(input).toHaveAttribute('type', 'password');
    const toggle = screen.getByRole('button', { name: 'Показати пароль' });
    expect(toggle.className).toContain('size-12');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Сховати пароль' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('помилка під полем через aria-describedby', () => {
    render(<PasswordField label="Пароль" error="Вкажіть пароль" />);
    const input = screen.getByLabelText('Пароль');
    expect(input).toHaveAccessibleDescription('Вкажіть пароль');
    // Червона рамка лишається і у фокусі; фокус показує кільце :focus-visible.
    expect(input.className).toContain('border-danger');
    expect(input.className).not.toContain('focus:border-ink');
    expect(input.className).not.toContain('outline-none');
  });
});
