// Planetary rock and the distant skyline from the R3 height survey. A wreck
// needs only the visible profiles. Do not allocate an outdoor simulation or
// disturb the walkable deck, the closed samples, or the expedition orders.
import { PLANETS } from '../../../../shared/war/galaxy.ts';
import { outcrop } from './bedrock.ts';
import { tone } from './ecology.ts';
import type { ExpeditionPlan, Side } from './expeditionPlan.ts';
import { histories } from './geology.ts';
import { noise } from './land.ts';
import { landing, type Landing } from './landings.ts';
import { fabric } from './rockRelief.ts';
import { sunlight, type Brush } from './shiftBrush.ts';

// Conquest and open missions use this landing's own seed and landform.
// A survey without a valid region falls back to the host world's chart origin,
// as the sightline to the sun does. The daily mission seed never moves a ridge.
export function groundBelow({ province, at }: Pick<ExpeditionPlan, 'province' | 'at'>) {
  const site = landing(at);
  if (site?.province.id === province.id) return site;
  return landing(PLANETS.get(province.id)!.regions[0]!)!;
}

// Invert the same 352-pixel projection as the sun and moons. The corners at
// columns 128 and 832 are the exact same rays on adjacent cardinal views.
// Seed the range once for the district rather than once per face.
export function transect({ province: p, seed, shape }: Landing) {
  const n = noise(seed);
  const earth = outcrop(p, seed, shape, 1, n);
  const { planes } = fabric(p, seed);
  const { erosion, rain } = histories[p.id]!;
  const eye = Math.max(0, earth(0, 0)) + 2.4;
  return (side: Side, column: number, distance: number) => {
    const u = (column - 480) / 352;
    const scale = Math.sqrt(1 + u * u);
    const forward = distance / scale,
      right = forward * u;
    const [x, z] =
      side === 'N'
        ? [right, -forward]
        : side === 'E'
          ? [forward, right]
          : side === 'S'
            ? [-right, forward]
            : [-forward, -right];
    const height = earth(x, z);
    const plane = planes(x, height, z, n(x, z, 180, 19) - 0.5);
    const bedding = 1 - Math.abs(2 * (plane - Math.floor(plane)) - 1);
    const ledge = (0.9 + 1.6 * bedding) / erosion;
    return { height, relief: ((height - eye) * 352) / forward, ledge, wet: rain * (1 - bedding), bedding };
  };
}

// A distant massif, then the middle escarpment. Sample each along the ray
// and draw the nearest visible bed over the further slopes. Keep ridge
// shading on the planet's daylight palette, including on the night side.
export function rockFace(b: Brush, plan: ExpeditionPlan, side: Side) {
  const { land, sky } = sunlight(plan);
  const cross = transect(groundBelow(plan));
  const along = side === 'N' ? sky.sun[0] : side === 'E' ? sky.sun[2] : side === 'S' ? -sky.sun[0] : -sky.sun[2];
  const wash = (colour: number, haze: number) => '#' + tone(colour, land.haze, haze).toString(16).padStart(6, '0');
  for (const outer of [true, false]) {
    const base = outer ? 165 : 185,
      cloud = outer ? 0.68 : 0.47;
    const lit = wash(land.land[2], cloud),
      shade = wash(land.land[3], cloud);
    const cap = wash(land.land[4], cloud),
      silt = wash(land.land[1], cloud);
    const distances = outer ? [1840, 1640, 1440, 1260] : [925, 692, 486];
    let prior: number | undefined;
    for (let x = 0; x < 960; x += 2) {
      let ridge = cross(side, x, distances[0]!);
      for (let i = 1; i < distances.length; i++) {
        const at = cross(side, x, distances[i]!);
        if (at.relief > ridge.relief) ridge = at;
      }
      const top = base - 141 * Math.tanh(Math.max(-12, ridge.relief) / 141);
      const slope = top - (prior ?? top);
      const colour = slope * along > 0.16 ? shade : ridge.wet > 0.93 ? silt : lit;
      b.rect(x, top, 2, 321 - top, colour);
      if (ridge.ledge > 0.74) b.rect(x, top, 2, ridge.ledge, cap);
      if (ridge.bedding > 0.46) {
        const seam = top + 3 + ridge.bedding * 13;
        b.rect(x, seam, 2, 1, shade);
        if (!outer && ridge.ledge > 2) b.rect(x, seam + 3, 2, 2, silt);
      }
      prior = top;
    }
  }
}
