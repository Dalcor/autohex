/**
 * Формат грошей і тривалості — спільний для сайту (apps/web/src/lib/format.ts реекспортує)
 * і для листів M6, щоб «від 1 150 ₴» і «близько 1 год 15 хв» читалися однаково всюди.
 */

/** Перед «₴» — вузький нерозривний пробіл. */
const NNBSP = ' ';
/** Між тисячами — звичайний нерозривний: вузький у пропорційних цифрах Onest майже не видно. */
const NBSP = ' ';

/** Групує тисячі нерозривним пробілом явно, без залежності від ICU. */
function groupThousands(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** Ціна в гривнях: 1200 → «1 200 ₴» (нерозривний пробіл між тисячами, вузький перед ₴). `from` додає «від». */
export function formatUAH(amount: number, opts: { from?: boolean } = {}): string {
  const value = `${groupThousands(amount)}${NNBSP}₴`;
  return opts.from ? `від ${value}` : value;
}

/** Тривалість роботи: 45 → «45 хв», 60 → «1 год», 75 → «1 год 15 хв», 480 → «8 год». */
export function formatDuration(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} хв`;
  return m === 0 ? `${h} год` : `${h} год ${m} хв`;
}

/** Ціна з типом: те, що потрібно для формату (послуга каталогу, знімок у заявці). */
export type PricedItem = { priceUah: number; priceType: 'FIXED' | 'FROM' };

/** Ціна послуги (AC-M1-01): 0 → «безкоштовно», FROM → «від 450 ₴», FIXED → «1 200 ₴». */
export function formatServicePrice(s: PricedItem): string {
  if (s.priceUah === 0) return 'безкоштовно';
  return formatUAH(s.priceUah, { from: s.priceType === 'FROM' });
}

/** Сума робіт: «від», якщо хоч одна ціна мінімальна; 0 — «безкоштовно». */
export function formatTotal(items: readonly PricedItem[]): string {
  const sum = items.reduce((acc, s) => acc + s.priceUah, 0);
  if (sum === 0) return 'безкоштовно';
  return formatUAH(sum, { from: items.some((s) => s.priceType === 'FROM') });
}
