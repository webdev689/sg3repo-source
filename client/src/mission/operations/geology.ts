// Each planet keeps its parent rock, uplift, dominant compass bearing and weathering history
// across landing sites. A landing seed varies the local dip and the age of individual scars.
import { cl, mix, sm } from '../field/kit.ts';
import { random, type noise } from './land.ts';
import type { Province } from './provinces.ts';

type Rock = 'granite' | 'shale' | 'chalk' | 'basalt' | 'sandstone' | 'quartzite' | 'gneiss';
/** Strike is a horizontal unit vector in world coordinates. Span is the distance between large folds.
 *  Spacing and dip describe the individual beds exposed in a cliff face. */
export interface Bedding {
  readonly rock: Rock;
  readonly x: number;
  readonly z: number;
  readonly span: number;
  readonly spacing: number;
  readonly dip: number;
  readonly moisture: number;
}
const strata: Record<Rock, readonly [metres: number, gradient: number]> = {
  granite: [7.1, 0.1],
  shale: [2.6, 0.18],
  chalk: [4.3, 0.07],
  basalt: [6.3, 0.04],
  sandstone: [3.8, 0.11],
  quartzite: [5.4, 0.26],
  gneiss: [3.2, 0.32],
};
function history(rock: Rock, strike: number, span: number, uplift: number, erosion: number, rain: number) {
  return { rock, strike, span, uplift, erosion, rain };
}
// Strike in degrees, spacing in metres. Hard young beds retain abrupt steps.
// The wind on a barren planet can wear it down even in the absence of rain.
export const histories: Record<string, ReturnType<typeof history>> = {
  briar: history('shale', 34, 293, 0.92, 1.08, 1.16),
  tern: history('granite', 112, 350, 1.34, 0.77, 0.98),
  rusk: history('basalt', 156, 175, 1.04, 0.64, 0.67),
  mire: history('shale', 76, 335, 0.66, 1.28, 1.35),
  bastion: history('sandstone', 16, 348, 1.18, 0.88, 0.75),
  suture: history('gneiss', 53, 232, 1.08, 0.77, 0.93),
  kestrel: history('gneiss', 104, 296, 1.12, 1.13, 1.32),
  juniper: history('chalk', 129, 431, 0.8, 1.33, 1.28),
  nacre: history('chalk', 57, 219, 0.89, 1.18, 1.05),
  thorn: history('quartzite', 31, 174, 1.25, 0.61, 0.8),
  parch: history('shale', 92, 442, 0.78, 1.22, 0.61),
  sylva: history('granite', 78, 265, 1.12, 0.93, 1.33),
  cress: history('granite', 161, 296, 1.13, 0.92, 1.12),
  flint: history('gneiss', 55, 237, 1.1, 1.06, 1.22),
  anvil: history('basalt', 72, 387, 1.26, 0.82, 0.7),
  brindle: history('gneiss', 164, 286, 1.0, 1.05, 0.92),
  vitria: history('quartzite', 141, 355, 0.92, 1.02, 0.72),
  marl: history('sandstone', 6, 229, 0.76, 1.31, 1.1),
  castor: history('basalt', 144, 227, 1.13, 1.09, 1.19),
  calyx: history('basalt', 23, 310, 1.03, 0.81, 0.84),
  orra: history('shale', 162, 403, 0.85, 1.32, 1.13),
  spar: history('quartzite', 3, 221, 1.18, 0.67, 0.6),
  cairn: history('granite', 21, 197, 1.15, 1.19, 0.83),
  vigil: history('chalk', 19, 415, 0.92, 1.38, 1.37),
  eidolon: history('shale', 89, 423, 0.75, 1.21, 1.11),
  ember: history('granite', 104, 295, 0.94, 1.24, 0.73),
  moth: history('chalk', 59, 203, 1.01, 1.32, 0.73),
  chime: history('quartzite', 68, 288, 1.16, 0.93, 0.91),
  lark: history('gneiss', 146, 361, 0.9, 1.12, 1.23),
  fallow: history('sandstone', 120, 454, 0.87, 1.23, 0.81),
  farwatch: history('basalt', 84, 367, 1.2, 0.84, 0.78),
};

/** A belt of resistant beds, with a break along it and a shorter spur at one end.
 * Its shape and silhouette follow the rock a planet exposes. */
export function range(province: Province, seed: number, n: ReturnType<typeof noise>) {
  const { rock, span, strike, uplift } = histories[province.id]!;
  const r = random(seed ^ 0x1466bc2);
  const heading = ((strike + (r() - 0.5) * 48) * Math.PI) / 180 + (r() < 0.5 ? Math.PI : 0);
  const ca = Math.cos(heading),
    sa = Math.sin(heading);
  const cross = (0.25 + r() * 0.32) * (r() > 0.5 ? 1 : -1) * 1024;
  const along = r() * 816 - 408,
    breadth = span * (0.78 + 0.47 * r()),
    saddle = r() * 260 - 130;
  const height = uplift * (0.92 + 0.16 * r());
  const length = 370 + r() * 450;
  const offset = 1150 * r() + 375,
    start = 224 - r() * 980;
  const [thickness, dip] = strata[rock];
  const beds: Bedding = {
    rock,
    x: ca,
    z: sa,
    span,
    spacing: thickness * (0.7 + span / 1000),
    dip,
    moisture: cl(histories[province.id]!.rain / 1.4),
  };
  function at(x: number, z: number) {
    const u = ca * x + sa * z,
      v = ca * z - sa * x;
    const a = n(u + offset, v + start, 370, 291);
    const b = n(0.77 * u - 0.64 * v, 0.77 * v + 0.64 * u, 147, 97);
    const c = n(u + 0.27 * v + start, v - 0.27 * u, 62, 71);
    const kink = 160 * (a - 0.5) + 48 * (c - 0.5);
    const p = u + 124 * (b - 0.5) + 18 * (c - 0.5);
    const q = v + kink;
    const axial = p - along,
      lateral = q - cross;
    const crest = 1 - Math.abs(2 * n(p * 0.57 + offset, q, span * 0.69, 294) - 1);
    const lip = 1 - Math.abs(2 * n(0.91 * p + 0.42 * q, 0.91 * q - 0.42 * p, span * 0.29, 829) - 1);
    const shoulder = 1 - Math.abs(axial) / (length * 1.53);
    const flank = 1 - Math.abs(lateral) / (breadth * (0.97 + 0.58 * b));
    const spur = 1 - Math.abs(lateral - 0.74 * axial - 109) / (0.73 * breadth);
    const pass = 0.48 + 0.52 * sm(Math.abs(axial - saddle) / 174);
    const seam = sm(flank) * sm(shoulder) * pass;
    const toe = sm(spur) * sm(1 - Math.abs(axial - 190) / 550);
    const face = Math.max(seam, toe * 0.65);
    const bedding = 0.56 * crest + 0.27 * lip + 0.17 * c;
    const relief = 0.62 * face + 0.38 * bedding;
    let crown;
    switch (rock) {
      case 'granite':
        crown = face * (0.58 + 0.58 * bedding) + 0.14 * crest * crest;
        break;
      case 'gneiss':
        crown = (0.19 + 0.88 * face) * (0.27 + 0.63 * crest * crest + 0.24 * lip);
        break;
      case 'quartzite':
        crown = (0.22 + face) * (0.22 + 0.62 * crest * crest * crest + 0.39 * lip * lip * lip);
        break;
      case 'sandstone':
        crown =
          0.31 * sm((relief - 0.23) / 0.26) + 0.45 * sm((relief - 0.49) / 0.11) + 0.23 * sm((relief - 0.68) / 0.12);
        break;
      case 'basalt':
        crown = 0.26 * relief + 0.29 * sm((relief - 0.32) / 0.11) + 0.41 * sm((relief - 0.57) / 0.086);
        break;
      case 'chalk':
        crown = sm((relief - 0.12) / 0.64) * (0.68 + 0.27 * c);
        break;
      case 'shale':
        crown = sm((relief - 0.08) / 0.84) * (0.55 + 0.52 * crest);
        break;
    }
    // Fine material collects below the scarps. Resist the temptation to stipple
    // the whole floodplain with the same high-frequency relief as the exposed bed.
    const shear = sm((q + 98 * (b - 0.5) - cross * 0.71) / (36 + 55 * c));
    const fault = shear * sm((a - 0.29) * 2) * (0.28 + 0.72 * lip);
    const base = sm((0.68 * a + 0.32 * b - 0.41) * 2.2);
    const exposed = cl(base * 0.9 + 1.52 * face + 0.63 * fault);
    const fine = n(p, q, 24, 101) - 0.5;
    const grit = fine * 3.1 + 1.23 * (n(p - 0.43 * q, q + 0.43 * p, 11, 73) - 0.5);
    const scree = (c - 0.5) * 8 + grit;
    const wash = 2 * (a - 0.5) + 1.5 * (b - 0.5) + 0.14 * scree;
    const floor = mix(wash, (b - 0.5) * 14 + scree, exposed);
    const hills = height * (base * (11 + 25 * bedding) + 26 * fault + 88 * crown * exposed);
    return { p, q, a, b, c, kink, grit, wash, floor, hills, crown, bedding, exposed, fine };
  }
  at.bedding = beds;
  return at;
}
