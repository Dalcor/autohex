// Формат цін і тривалості живе в контрактах: його ділять сайт і листи M6 (D-653, D-657).
export { formatDuration, formatServicePrice, formatUAH } from '@autohex/contracts';

/** Нерозривний пробіл. */
const NBSP = '\u00a0';

/**
 * Нерозривний пробіл після однолітерних слів («і», «в», «з», «у», «а», «о»): сполучник не висить у кінці рядка
 * («…оливи і / масляного фільтра» → «…оливи / і масляного фільтра»).
 */
export function keepShortWords(text: string): string {
  return text.replace(/(^|\s)([іївзуаоІВЗУАО])\s+/gu, `$1$2${NBSP}`);
}
