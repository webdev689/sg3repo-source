// The land a road runs through: one height for any place, so the tiles of a chase and the ground of a film are the
// same ground. The room owns the drivable strip, with cuttings and ridges beyond it.
import type { RoadState } from '../../rules/vehicles.ts';
import { abs, max, pow, sm, tau, type V } from '../field/kit.ts';
import { soil, tone } from '../operations/ecology.ts';
import { noise } from '../operations/land.ts';
import type { Soil } from '../render/g.ts';
import { distanceOn, jumpRise, junctions, roadGround, roadX, roadY, roughAt, wetAt } from './road.ts';

export const TILE = 40;
const ROW = 5;
// Sample the short crests and wash more closely. Adjacent tiles share every boundary corner.
export const rowStep = (index: number) => {
  const d = distanceOn(-index * TILE);
  if (d === 880 || d === 1600) return 1.25;
  if (junctions.some((entry) => d < Math.abs(entry) - 26 && d + TILE > Math.abs(entry) - 48)) return 2.5;
  return d >= 640 && d < 2720 ? 2.5 : ROW;
};
/** Across the road: close together by the shoulders, then ever wider out to the ridges. */
const right = [
  0, 1.2, 3.5, 5.5, 7, 9, 10.5, 12.5, 14, 15.5, 17.5, 19, 21, 24, 26, 32, 40, 52, 71, 97, 132, 180, 245, 335, 460, 640,
];
export const across = [
  ...right
    .slice(1)
    .map((u) => -u)
    .reverse(),
  ...right,
];
export const ROOT_COLUMNS = right.indexOf(97);

/** The room shapes both flanks, including the raised track. */
export const SHOULDER = 26;
const n = noise(90217);

/** What the Axis makes of the ground, dark flesh and red mineral, for `tone`. */
const FLESH = [0x3d1722, 0x6d2230, 0x93303a, 0x2a1019] as const;

export function landHeight(road: RoadState, x: number, z: number): number {
  const u = x - roadX(road, z),
    out = abs(u),
    level = roadGround(road, x, z);
  if (out <= SHOULDER) return level;
  const side = u < 0 ? 517 : 0;
  // Alternate broad alluvial fans with steep cuts. Vary the two sides independently
  // and lower the near bank where each of the three streams enters the channel.
  const d = distanceOn(z);
  const cut = roughAt(z),
    stream = (d < 1380 || d > 1800 ? u > 0 : u < 0) ? wetAt(z) : 0,
    gully = cut * sm((n(z, side, 82, 17) - 0.18) * 1.65) * (1 - 0.84 * stream),
    rise = sm((out - SHOULDER) / (34 - 22 * gully)),
    far = sm((out - 140) / 250);
  const bank = (n(z, side, 135, 11) - 0.46) * 27;
  const rough = (n(x, z, 44, 3) - 0.5) * 11 + (n(x, z, 15, 5) - 0.5) * 3;
  const ridge = 26 + 118 * pow(n(x, z, 165, 21), 1.7) + 21 * n(x, z, 52, 8);
  // Keep the visible escarpment outside the room's wheel and fire corridor.
  const sidewall = (6 + 11 * n(z, side, 41, 13)) * cut + 10 * gully - 8 * stream;
  // Cut a notch for the old viaduct. Let the far abutment meet the rock again.
  const notch = u > 0 && d > 720 && d < 790 ? 11 * sm((d - 720) / 22) * sm((790 - d) / 17) * sm((78 - u) / 17) : 0;
  // The ramp lips stop at the shoulder instead of leaving a line across the whole valley.
  const shoulder = roadY(road, z) - level - jumpRise(z);
  return max(14, level + rise * (shoulder + (bank + sidewall) * (1 - 0.6 * far) + rough - notch) + far * ridge);
}

/** The ground at (x, z): its height, and its colour there, `turned` of the way to what the Axis leaves. */
export function landAt(road: RoadState, x: number, z: number, turned = 0, lift = 0): { p: V; soil: Soil } {
  const d = 1.4;
  const y = landHeight(road, x, z);
  const dx = (landHeight(road, x + d, z) - y) / d,
    dz = (landHeight(road, x, z + d) - y) / d;
  const out = abs(x - roadX(road, z));
  const steep = sm((Math.hypot(dx, dz) - 0.42) * 2.2);
  const broad = n(x, z, 71, 31),
    fine = n(x, z, 12, 9);
  let colour = tone(0x5c5046, 0x7a6248, sm((broad - 0.25) * 1.7));
  colour = tone(colour, 0x55503f, sm((n(x, z, 103, 44) - 0.56) * 4) * 0.7);
  colour = tone(colour, 0x57504b, steep);
  colour = tone(0x6a5d4d, colour, sm((out - 8) / 9));
  const cut = roughAt(z);
  if (cut > 0) {
    const bed = tone(0x694e3e, 0x97816b, broad);
    colour = tone(colour, tone(tone(bed, 0x403d36, wetAt(z)), 0x554139, sm((out - 11) / 14)), cut);
  }
  let shade = 0.86 + 0.24 * fine;
  if (turned > 0) {
    // Muscle runs in bands down the slopes, with the mineral showing dark between them.
    const cord = 0.5 + 0.5 * Math.sin(x * 0.31 + z * 0.17 + 5 * broad + 3 * fine);
    const meat = tone(tone(FLESH[0], FLESH[1], cord), FLESH[2], sm((fine - 0.6) * 3.6));
    colour = tone(colour, tone(meat, FLESH[3], steep * 0.7), turned);
    shade += turned * 0.16 * (cord - 0.4);
  }
  return { p: [x, y + lift, z], soil: soil(colour, dx, dz, shade) };
}

/** A number from 0 to 1 that belongs to a place, whichever tile asks. */
export const chance = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + 0.37 * tau) * 43758.5453;
  return v - Math.floor(v);
};
