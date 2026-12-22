import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeQueryClient } from '@/components/providers/query-provider';
import { Badge } from './badge';
import { Checkbox } from './checkbox';
import { Select } from './select';
import { Textarea } from './textarea';
import { TextField } from './text-field';

describe('Поля дизайн-системи', () => {
  it('TextField: підпис над полем, помилка пов’язана через aria-describedby', () => {
    render(<TextField label="Ім’я" error="Вкажіть ім’я" />);
    const input = screen.getByRole('textbox', { name: 'Ім’я' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Вкажіть ім’я');
    expect(input.className).toContain('min-h-12');
  });

  it('Textarea: лічильник символів і позначка «(необов’язково)»', () => {
    render(<Textarea label="Коментар" optional maxLength={500} />);
    const field = screen.getByRole('textbox', { name: /Коментар/ });
    expect(screen.getByText('(необов’язково)', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('0 / 500')).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'Скрипить' } });
    expect(screen.getByText('8 / 500')).toBeInTheDocument();
  });

  it('Checkbox: клік по підпису перемикає, помилка під полем', () => {
    const onChange = vi.fn();
    render(<Checkbox label="Погоджуюся" onCheckedChange={onChange} error="Потрібна ваша згода" />);
    fireEvent.click(screen.getByText('Погоджуюся'));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('checkbox', { name: 'Погоджуюся' })).toHaveAccessibleDescription(
      'Потрібна ваша згода',
    );
  });

  it('Select: тригер — combobox з підписом і плейсхолдером', () => {
    render(
      <Select
        label="Марка"
        placeholder="Оберіть марку"
        options={[{ value: 'kia', label: 'Kia' }]}
      />,
    );
    const trigger = screen.getByRole('combobox', { name: 'Марка' });
    expect(trigger).toHaveTextContent('Оберіть марку');
    expect(trigger.className).toContain('min-h-12');
  });

  it('Badge: тон статусу «Нова» — акцентна заливка, «пігулка»', () => {
    render(<Badge tone="accent">Нова</Badge>);
    expect(screen.getByText('Нова').className).toMatch(/bg-accent.*|rounded-full/);
  });
});

describe('QueryProvider', () => {
  it('GET повторюється 1 раз, мутації — без повторів', () => {
    const opts = makeQueryClient().getDefaultOptions();
    expect(opts.queries?.retry).toBe(1);
    expect(opts.mutations?.retry).toBe(0);
  });

  it('без мережі запити й мутації не стають на паузу, а падають з помилкою (D-042)', () => {
    const opts = makeQueryClient().getDefaultOptions();
    expect(opts.queries?.networkMode).toBe('always');
    expect(opts.mutations?.networkMode).toBe('always');
  });

  it('F-07 після відновлення мережі запит з помилкою перезапитується сам (D-090)', () => {
    const client = makeQueryClient();
    expect(client.getDefaultOptions().queries?.refetchOnReconnect).toBe(true);
    // TanStack за networkMode 'always' без явного значення вимикає refetchOnReconnect — перевіряємо підсумок.
    expect(client.defaultQueryOptions({ queryKey: ['x'] }).refetchOnReconnect).toBe(true);
  });
});
