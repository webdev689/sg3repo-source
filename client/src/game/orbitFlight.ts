// The same passage for every vessel in orbit, whether a player's ship or a First Fleet.
const FLIGHT_MS = 5000;
const AFAR = 9;

/** Fraction of the way to station, measured over a frame of `elapsed` milliseconds. */
export function approach(arrived: number, leaving: boolean, elapsed: number, steady: boolean): number {
  if (steady) return Number(!leaving);
  const change = Math.max(0, elapsed) / FLIGHT_MS;
  return Math.min(1, arrived + (leaving ? -change : change));
}

/** Start far out and ease in along the same sight line, or follow it in reverse when leaving. */
export const distanceScale = (arrived: number) => 1 + (AFAR - 1) * (1 - arrived) ** 3;
