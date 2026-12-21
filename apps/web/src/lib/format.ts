import { formatUAH, type Service } from '@autohex/contracts';

// formatUAH і formatDuration живуть у контрактах: їх ділять сайт і листи M6 (D-653).
export { formatDuration, formatUAH } from '@autohex/contracts';

/**
 * Ціна послуги з каталогу (AC-M1-01): 0 → «безкоштовно», FROM → «від 450 ₴», FIXED → «1 200 ₴».
 * Тип ціни — з контракту GET /services.
 */
export function formatServicePrice(s: Pick<Service, 'priceType' | 'priceUah'>): string {
  if (s.priceUah === 0) return 'безкоштовно';
  return formatUAH(s.priceUah, { from: s.priceType === 'FROM' });
}
