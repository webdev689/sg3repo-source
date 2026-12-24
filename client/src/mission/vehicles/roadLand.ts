// The land a road runs through: one height for any place, so the tiles of a chase and the ground of a film are the
// same ground. Level across the road and its shoulders, then cuttings and open falls, then ridges.
import type { RoadState } from '../../rules/vehicles.ts';
import { abs, max, pow, sm, tau, type V } from '../field/kit.ts';
import { soil, tone } from '../operations/ecology.ts';
import { noise } from '../operations/land.ts';
import type { Soil } from '../render/g.ts';
import { roadX, roadY } from './road.ts';

/** How far from its middle the ground is as level as the road. */
export const SHOULDER = 12.5;
const n = noise(90217);

/** What the Axis makes of the ground, dark flesh and red mineral, for `tone`. */
const FLESH = [0x3d1722, 0x6d2230, 0x93303a, 0x2a1019] as const;

export function landHeight(road: RoadState, x: number, z: number): number {
  const u = x - roadX(road, z),
    out = abs(u),
    level = roadY(road, z);
  if (out <= SHOULDER) return level;
  const side = u < 0 ? 517 : 0;
  const rise = sm((out - SHOULDER) / 32),
    far = sm((out - 140) / 250);
  const bank = (n(z, side, 135, 11) - 0.46) * 27;
  const rough = (n(x, z, 44, 3) - 0.5) * 11 + (n(x, z, 15, 5) - 0.5) * 3;
  const ridge = 26 + 118 * pow(n(x, z, 165, 21), 1.7) + 21 * n(x, z, 52, 8);
  return max(14, level + rise * (bank * (1 - 0.6 * far) + rough) + far * ridge);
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
