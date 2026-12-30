import type { G, Point } from '../render/g.ts';
import { gridOf, step, random } from './land.ts';
import { tau, species } from '../field/kit.ts';
import { plant } from '../field/understory.ts';
import { disturbed, type Cleared } from './clearance.ts';
import type { Cut } from './fieldDamage.ts';
import { tone, type Raise } from './ecology.ts';
import { gapTo, type Region } from './regions.ts';
import { cast } from './provinces.ts';
import { shelter, sheltered, shelterStone } from './shelters.ts';
import type { Stand } from './structures.ts';
import { hewn } from './rocks.ts';
import { rockContacts } from './rockContacts.ts';

/** How far from the middle of its stand a seedling may root, in metres: to the west, to the east, and to the north or
 *  the south. A stand by the edge of its tile strews some of them over the next. */
export const strewn = { west: 10, east: 11, across: 6 } as const;

// Group slopes into joints, fans and windrows. Keep the long faces parallel inside a cell
// but vary the cap and the fracture across the group.
export function outcrops(
  /** Draw the shapes, or keep just the bounds of the tall ones for a flight. */
  pen: G | Raise,
  op: Region,
  wear: Uint8Array,
  x0: number,
  z0: number,
  range: number,
  id: number,
  distant = false,
  /** Told of each boulder too large to step over, as the boxes it fills. */
  boulder?: (rock: Stand) => void,
  /** Where a blast or a cleared place leaves no plant. The rocks lie as they would without either. */
  cuts?: readonly Cut[],
  cleared?: Cleared,
) {
  const g = typeof pen === 'function' ? undefined : pen,
    raise = typeof pen === 'function' ? pen : undefined;
  const { count, extent } = gridOf(op);
  const r = random(id * 2731 + op.seed);
  const p = op.province,
    wet = p.terrain === 'spore' || p.terrain === 'ocean',
    ice = p.terrain === 'frost',
    sand = p.terrain === 'desert',
    coal = p.terrain === 'cinder',
    struck = p.terrain === 'storm';
  const feature = shelter(op, wear, x0, z0, range, id);
  if (feature) shelterStone(op, feature, g, distant, boulder, raise);
  const plots = op.landmarks,
    sample = (x: number, z: number) => Math.round((x + extent) / step) + Math.round((z + extent) / step) * count;
  const clear = (x: number, z: number, span: number) =>
    Math.max(Math.abs(x), Math.abs(z)) < extent &&
    op.roadDistance(x, z) > span + 8 &&
    !op.sites.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (29 + span) ** 2) &&
    !(span > 0 && plots.some((t) => gapTo(t, x, z) < span + 4)) &&
    !wear[sample(x, z)] &&
    !sheltered(feature, x, z, span);
  for (let i = 0; i < (wet ? 11 : 8); i++) {
    const cx = x0 + range * r(),
      cz = z0 + range * r(),
      y0 = op.height(cx, cz);
    if (y0 < -1 || !clear(cx, cz, 0)) continue;
    const tilt = op.land.n(cx, cz, 183, 486) * 3.1;
    if (wet && y0 < 38) {
      const row = op.sites.some((s) => s.kind === 'siphon' && Math.hypot(cx - s.x, cz - s.z) < 81) ? 8 : 0;
      for (let j = 0; j < 14; j++) {
        const x = cx + r() * (strewn.west + strewn.east) - strewn.west,
          z = cz + r() * (2 * strewn.across) - strewn.across,
          y = op.height(x, z);
        if (!clear(x, z, 0) || y < -0.15) continue;
        const slot = row + (y < 6 ? 1 : (j % 3) + 1),
          sp = species[slot]!;
        const h = sp.meters * (r() + 1.15) * (y < 8 ? 1.45 : 1);
        if (y <= 0 || (distant && h < 3.4) || cleared?.(x, z) || disturbed(cuts, x, z)) continue;
        const dx = op.height(x + 0.5, z) - op.height(x - 0.5, z),
          dz = op.height(x, z + 0.5) - op.height(x, z - 0.5);
        if (Math.hypot(dx, dz) > 0.72) continue;
        if (h > 5) raise?.(x, z, ((h * sp.rect[2]) / sp.rect[3]) * 0.55, y + h);
        if (g) plant(g, slot, x, y, z, h, tone(0xffffff, p.land[0], 0.17, 0.94 + (0.12 * (j % 5)) / 4), dx, dz);
      }
      continue;
    }
    const big = i < 2 && op.land.n(cx, cz, 96, 45) > 0.42 && !wet;
    const size = big ? 4 + 6 * r() : 0.67 + r() * 1.64;
    const scale = coal ? 1.32 : ice ? 0.85 : sand ? 1.85 : struck ? 1.5 : 0.73;
    if (wet && i >= 3) continue;
    for (let k = 0; k < (big ? 5 : 3); k++) {
      const x = cx + (r() - 0.5) * size * 4 + Math.cos(tilt) * k * size * 0.52,
        z = cz + (r() - 0.5) * size * 2 + Math.sin(tilt) * k * size * 0.52;
      const width = size * (0.42 + r() * 0.94),
        y = op.height(x, z);
      if (!clear(x, z, width * 1.8) || y < 0) continue;
      // Nothing loose comes to rest on a cliff.
      const drop = Math.hypot(op.height(x + 3, z) - op.height(x - 3, z), op.height(x, z + 3) - op.height(x, z - 3)) / 6;
      if (drop > 0.9) continue;
      const top = width * scale * (0.44 + r() * 1.15),
        n = big ? 6 : 4;
      const depth = width * (0.48 + 0.35 * r()),
        lean = (r() - 0.38) * 0.58;
      const layers = big ? (sand ? [0, 0.27, 0.34, 0.72, 0.86, 1] : [0, 0.7, 1]) : [0, 1];
      const base = ice ? cast(p, 0x475864) : p.land[3],
        cap = ice ? cast(p, 0xd4dde3) : coal ? 0x443534 : p.land[4];
      const phase = tilt + r() * 0.57;
      if (top > 4) raise?.(x + (top * lean) / 2, z, width * 1.4 + Math.abs(top * lean) / 2, y + top + width * 0.14);
      const ring = layers.map((f, j) =>
        Array.from({ length: n }, (_, v): Point => {
          const a = (v * tau) / n + phase,
            s = (0.81 + r() * 0.32) * (j === 0 ? 1.2 : sand && j % 2 === 0 ? 0.98 : 1 - 0.29 * f);
          // Embed the toe on the downhill side even where a cut is steeper
          // than the boulder itself. A horizontal open base can show daylight.
          const X = x + Math.cos(a) * width * s + top * f * lean,
            Z = z + Math.sin(a) * depth * s;
          const root = j === 0 ? Math.min(y - width, op.height(X, Z) - 0.9 - width * 0.29) : 0;
          return [X, j === 0 ? root : y + top * f + Math.sin(a) * width * 0.14, Z];
        }),
      );
      // A side keeps the shade it was given all the way up, whatever it is cut into.
      const shades = Array.from({ length: n }, () =>
        layers.slice(1).map((_unused, q) => {
          const factor =
            ice && q === layers.length - 2 ? 0.77 : sand && q === 1 ? 0.13 : coal ? r() * 0.56 : 0.12 + r() * 0.48;
          return [factor, 0.82 + r() * 0.32] as const;
        }),
      );
      const ink = (layer: number, side: number, shade: number) => {
        const [factor, own] = shades[side]![layer - 1]!;
        return tone(base, cap, factor, own * shade);
      };
      const seed = id * 97 + i * 11 + k;
      if (boulder) rockContacts(ring, seed, op.height, y, y + top, 0, 'stone', boulder);
      if (g) hewn(g, ring, ink, cap, seed, distant);
    }
  }
}
