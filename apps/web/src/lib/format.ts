const NNBSP = ' ';

/** Групує тисячі вузьким нерозривним пробілом явно, без залежності від ICU. */
function groupThousands(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
}

/** Ціна в гривнях: 1200 → «1 200 ₴» (вузькі нерозривні пробіли). `from` додає «від». */
export function formatUAH(amount: number, opts: { from?: boolean } = {}): string {
  const value = `${groupThousands(amount)}${NNBSP}₴`;
  return opts.from ? `від ${value}` : value;
}
