import { shortCount } from '../platform/quantity.ts';
export { full, shortCount } from '../platform/quantity.ts';

/** The narrow badge has room for up to three digits and a unit. The full count stays in the inspector. */
export function stackBadge(count: number) {
  if (count <= 1) return '';
  const amount = String(count);
  const compact = count >= 1000 ? ' data-compact="' + shortCount(amount, true) + '"' : '';
  return `<b${compact}>${shortCount(amount)}</b>`;
}
