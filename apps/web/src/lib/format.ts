const uah = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 });

/** Ціна в гривнях: 1200 → «1 200 ₴». `from` додає «від» для діапазонних послуг. */
export function formatUAH(amount: number, opts: { from?: boolean } = {}): string {
  const value = `${uah.format(amount).replace(/ /g, ' ')} ₴`;
  return opts.from ? `від ${value}` : value;
}
