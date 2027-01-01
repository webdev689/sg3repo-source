// The four sidearms share the twelve ADS exposures drawn by drawCarmine in tools/guns/page/src/live.js.
// Each matrix is the receiver's turn about (96.5, 62.5), translated to the sight origin (96, 62).
// The kit comparison in sightMotion.test.ts checks the pivot as well as rotation and scale.
import type { Firearm } from './firearmAtlas.ts';
import type { Firing } from './firearmMotion.ts';

const wrist = [
  { x: 95.470748867, y: 60.476435595, a: 1.035034502, b: -0.009921861 },
  { x: 93.381865477, y: 55.117047536, a: 1.174831475, b: -0.049356758 },
  { x: 91.71845669, y: 51.361400796, a: 1.290947431, b: -0.082041734 },
  { x: 91.977723394, y: 51.924218097, a: 1.272458364, b: -0.07683696 },
  { x: 92.772987917, y: 53.700301964, a: 1.216684509, b: -0.06113873 },
  { x: 93.828337546, y: 56.191866212, a: 1.14453752, b: -0.040824855 },
  { x: 94.785909743, y: 58.618267364, a: 1.080431909, b: -0.022749457 },
  { x: 95.543460454, y: 60.680843442, a: 1.030223169, b: -0.008560577 },
  { x: 96.151626179, y: 62.452914835, a: 0.989943885, b: 0.002852351 },
  { x: 96.204754154, y: 62.613504492, a: 0.986416526, b: 0.003853384 },
  { x: 96.04075263, y: 62.120959954, a: 0.997298618, b: 0.000766019 },
  { x: 96, y: 62, a: 1, b: 0 },
] as const;

/** Resting centre on the same cel as the receiver and the flash. */
export const sightRow = (pistol: boolean) => (pistol ? 62 : 54);

/** Apply with transform(a, b, -b, a, x, y) in the gun's own 192 × 108 coordinates. */
export function sightMotion(v: Pick<Firearm, 'turns'>, f: Pick<Firing, 'moving' | 'steady' | 'tick' | 'shift'>) {
  if (v.turns) {
    const rest = wrist[wrist.length - 1]!;
    return f.moving && !f.steady ? (wrist[f.tick] ?? rest) : rest;
  }
  return { x: 96 + f.shift[0], y: 54 + f.shift[1], a: 1, b: 0 };
}
