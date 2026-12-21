import type { Service } from '@autohex/contracts';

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

/**
 * Ціна послуги з каталогу (AC-M1-01): 0 → «безкоштовно», FROM → «від 450 ₴», FIXED → «1 200 ₴».
 * Тип ціни — з контракту GET /services.
 */
export function formatServicePrice(s: Pick<Service, 'priceType' | 'priceUah'>): string {
  if (s.priceUah === 0) return 'безкоштовно';
  return formatUAH(s.priceUah, { from: s.priceType === 'FROM' });
}

/** Тривалість роботи: 45 → «45 хв», 60 → «1 год», 75 → «1 год 15 хв», 480 → «8 год». */
export function formatDuration(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} хв`;
  return m === 0 ? `${h} год` : `${h} год ${m} хв`;
}

/**
 * Нерозривний пробіл після однолітерних слів («і», «в», «з», «у», «а», «о»): сполучник не висить у кінці рядка
 * («…оливи і / масляного фільтра» → «…оливи / і масляного фільтра»).
 */
export function keepShortWords(text: string): string {
  return text.replace(/(^|\s)([іївзуаоІВЗУАО])\s+/gu, `$1$2${NBSP}`);
}
