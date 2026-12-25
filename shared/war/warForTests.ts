// A war with the fronts a test needs and no others, on the map as it began.
import { begin, type Front, type War } from './war.ts';

export const HOUR_NOW = 480_000;
const NOTHING = { Crimson: 0, Jovian: 0, Saturnian: 0, Dorset: 0 };

export function warWith(...fronts: (Pick<Front, 'region' | 'attacker' | 'defender'> & Partial<Front>)[]): War {
  const whole = fronts.map((front) => ({
    ...{ opened: HOUR_NOW, ends: HOUR_NOW + 48, bar: 0.5, steady: HOUR_NOW, pushed: NOTHING },
    ...front,
  }));
  return { ...begin(HOUR_NOW), fronts: whole };
}
