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
