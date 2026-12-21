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
