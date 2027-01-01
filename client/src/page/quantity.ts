import { full, shortCount } from '../platform/quantity.ts';
export { full, shortCount } from '../platform/quantity.ts';

/** The narrow badge has room for up to three digits and a unit. The full count stays in the inspector. */
export function stackBadge(count: number) {
  if (count <= 1) return '';
  const amount = String(count);
  const compact = count >= 1000 ? ' data-compact="' + shortCount(amount, true) + '"' : '';
  return `<b${compact}>${shortCount(amount)}</b>`;
}

export function creditValue(amount: number) {
  return full(amount) + (amount === 1 ? ' Credit' : ' Credits');
}

/** `count` of a `thing` whose plural only takes an s. */
export const plural = (count: number, thing: string) => `${full(count)} ${thing}${count === 1 ? '' : 's'}`;

export function pawnQuote(price: number, units: number) {
  return 'Vendor · ' + creditValue(price * units) + (units > 1 ? ' for ×' + full(units) : '');
}
