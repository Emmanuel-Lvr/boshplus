import type { CountryRow, Rates } from './types';

/** Currencies offered first in the converter: Cameroon's and its neighbours', then the ones students meet most. */
export const COMMON_CURRENCIES = ['XAF', 'XOF', 'NGN', 'EUR', 'USD', 'GBP', 'CAD', 'ZAR', 'CNY'] as const;

/** Every currency code the rates cover, the common ones first. */
export function currencyCodes(rates: Rates): string[] {
  const all = new Set([rates.base, ...Object.keys(rates.rates)]);
  const first = COMMON_CURRENCIES.filter((code) => all.has(code));
  return [...first, ...[...all].filter((code) => !first.includes(code as (typeof COMMON_CURRENCIES)[number])).sort()];
}

/** Changes an amount from one currency to another through the base currency. null when either currency is not covered. */
export function convert(amount: number, from: string, to: string, rates: Rates): number | null {
  if (!Number.isFinite(amount)) return null;
  const rateOf = (code: string) => (code === rates.base ? 1 : rates.rates[code]);
  const a = rateOf(from);
  const b = rateOf(to);
  if (!a || !b || a <= 0 || b <= 0) return null;
  return (amount / a) * b;
}

/** Money to at most two decimal places (more for very small amounts), with spaces between the thousands. */
export function money(value: number): string {
  const places = Math.abs(value) >= 1 || value === 0 ? 2 : 4;
  const [whole, part] = value.toFixed(places).split('.');
  const trimmed = part.replace(/0+$/, '');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${trimmed ? `.${trimmed.padEnd(2, '0')}` : ''}`;
}

/** Countries in the order the World Explorer shows them: Cameroon, then the rest of Africa, then everyone else, each A to Z. */
export function orderCountries(rows: CountryRow[]): CountryRow[] {
  const rank = (row: CountryRow) => (row.code === 'CM' ? 0 : row.african ? 1 : 2);
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** Countries whose name, capital or code matches what was typed. */
export function filterCountries(rows: CountryRow[], text: string, africaOnly: boolean): CountryRow[] {
  const q = text.trim().toLowerCase();
  return rows.filter((row) => (!africaOnly || row.african) && (!q || row.name.toLowerCase().includes(q) || row.capital.toLowerCase().includes(q) || row.code.toLowerCase() === q));
}
