/** Keep the exact integer visible in the reading and available to assistive technology. */
export const full = (n: number) => n.toLocaleString('en-US');

/** Truncate by whole digits. Never round a balance up, even at the last safe integer. */
export function shortCount(value: string, narrow = false): string {
  if (value.length <= (narrow ? 3 : 5) || !/^\d+$/.test(value)) return value;
  const group = Math.min(5, Math.floor((value.length - 1) / 3));
  const cutoff = value.length - 3 * group;
  const digit = value[cutoff];
  const decimal = !narrow && cutoff <= 2 && digit !== '0' ? '.' + digit : '';
  return value.slice(0, cutoff) + decimal + ['', 'K', 'M', 'B', 'T', 'Q'][group]!;
}
