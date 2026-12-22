/**
 * Маскує email-адреси в тексті для логу: «olena@gmail.com» → «o***@gmail.com».
 * Логи Render бачить ширше коло, ніж базу; адреса клієнта — персональні дані (docs/spec.md 0.5, D-660).
 */
export function maskEmails(text: string): string {
  return text.replace(/([^\s<>"'@]{1})[^\s<>"'@]*@([^\s<>"',;]+)/g, '$1***@$2');
}
