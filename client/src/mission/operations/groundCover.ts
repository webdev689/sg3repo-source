// The last few inches of the landscape. Small, non-blocking growth and the stones between it
// belong only to the view. They never consume the generator used for trees, boulders or contacts.
import { habitatAt } from './biomes.ts';
import { tau } from '../field/kit.ts';
import { scree, sprig } from '../field/understory.ts';
import { sunkAt } from '../render/foliage.ts';
import type { Camera, G } from '../render/g.ts';
import { disturbed } from './clearance.ts';
import { tone, type Planting } from './ecology.ts';
import { hash } from './facades.ts';
import { windAt } from './front.ts';
import type { Cut, FieldWear } from './fieldDamage.ts';
import { gridOf, step } from './land.ts';
import type { Operation } from './layout.ts';
import type { PressedCover } from './pressedCover.ts';
import type { Terrain } from './provinces.ts';

type Ground = Pick<G, 'sprite' | 'tri'>;

// Grass, seed heads, low rosettes and branching fronds, in the living, dry, Axis and cold rows.
// A storm bends most colonies into long drifts. On the cinder beds they survive only in pockets.
const beds: Record<Terrain, { row: number; cover: number; stone: number; height: number; width: number }> = {
  spore: { row: 0, cover: 0.87, stone: 0.1, height: 0.36, width: 0.82 },
  ocean: { row: 0, cover: 0.73, stone: 0.15, height: 0.31, width: 0.53 },
  frost: { row: 12, cover: 0.49, stone: 0.4, height: 0.29, width: 0.67 },
  desert: { row: 4, cover: 0.45, stone: 0.4, height: 0.26, width: 0.64 },
  cinder: { row: 4, cover: 0.46, stone: 0.58, height: 0.27, width: 0.73 },
  crystal: { row: 8, cover: 0.6, stone: 0.34, height: 0.32, width: 0.74 },
  storm: { row: 12, cover: 0.56, stone: 0.33, height: 0.28, width: 0.33 },
};
export function gardenRow(terrain: Terrain) {
  // Settlers cultivate dry plants even on a crystal world.
  return terrain === 'crystal' ? 4 : beds[terrain].row;
}

// Which species leads a colony. Seed heads follow the water's edge and branching plants
// grow under the older trees. The neighbours share this choice, with a few smaller shoots.
function growth(belt: number, roll: number) {
  if (belt === 7 || belt === 1) return roll < 0.58 ? 1 : 0;
  if (belt === 2 || belt === 5) return roll < 0.44 ? 3 : roll < 0.75 ? 2 : 0;
  if (belt === 8 || belt === 9 || belt === 13) return roll < 0.53 ? 2 : 3;
  return roll < 0.51 ? 0 : roll < 0.68 ? 1 : roll < 0.86 ? 2 : 3;
}

const span = 64;
const cells = span / step;

/** A single 64 m square. Address each colony by its own grid coordinates. One cell of overlap gives
 *  a straddling cluster its full shape, with each root owned by exactly one square. A crater, a road
 *  or a landing can then remove any one root without moving the others. */
export function scatter(
  g: Ground,
  op: Operation,
  paint: Planting,
  i: number,
  j: number,
  cuts?: readonly Cut[],
  pressed?: ReturnType<PressedCover['patch']>,
) {
  const { extent, count } = gridOf(op);
  const { land, province, height } = op;
  const bed = beds[province.terrain];
  // A planet's upland and shoreline colours also seed its dominant strain. Two worlds
  // with the same terrain and mission seed grow different stands on the same landform.
  const strain = hash(province.land[1], province.land[0]),
    fullness = 0.91 + 0.18 * strain,
    width = bed.width * (1.1 - 0.2 * strain),
    stature = 0.92 + 0.15 * hash(province.land[2], province.land[4]);
  const wind = windAt(op.seed),
    prevailing = Math.atan2(wind.z, wind.x);
  const left = i * span - extent,
    top = j * span - extent;
  for (let b = j * cells - 1; b <= (j + 1) * cells; b++) {
    for (let a = i * cells - 1; a <= (i + 1) * cells; a++) {
      const seed = Math.imul(a, 0x1f123bb5) ^ Math.imul(b, 0x5f356495) ^ op.seed;
      const cx = (a + hash(seed, 1)) * step - extent,
        cz = (b + hash(seed, 2)) * step - extent;
      // Gaps across several colonies, not a uniform carpet. Use the same noise as the ground.
      const grain = land.grain(cx, cz),
        roots = (land.habitat?.(cx, cz) ?? 0.45) - 0.45;
      const centre = Math.min(count - 2, Math.max(1, a)) + count * Math.min(count - 2, Math.max(1, b));
      const soil = habitatAt(
        op,
        centre,
        op.heights[centre]!,
        (op.heights[centre + 1]! - op.heights[centre - 1]!) * 0.125,
        (op.heights[centre + count]! - op.heights[centre - count]!) * 0.125,
        roots + 0.45,
        grain,
      );
      const density = 0.56 + 0.42 * soil.flora;
      if (hash(seed, 3) > bed.cover * fullness * density * (0.35 + grain * 1.18 + 0.36 * roots)) continue;
      const angle = prevailing + (land.n(cx, cz, 56, 468) + 0.24 * hash(seed, 4) - 0.62) * tau * width,
        along = Math.cos(angle),
        across = Math.sin(angle);
      const group = 3 + Math.floor(hash(seed, 5) * 5),
        rock = hash(seed, 9);
      for (let n = 0; n < group; n++) {
        const arc = n * 2.4 + hash(seed, 6, n),
          radius = n ? (0.42 + (2.3 * n) / group) * (0.48 + 0.52 * hash(seed, 7, n)) : 0,
          u = radius * Math.cos(arc),
          v = radius * Math.sin(arc) * width;
        const x = cx + u * along - v * across,
          z = cz + u * across + v * along;
        if (x < left || x >= left + span || z < top || z >= top + span) continue;
        const k = Math.round((x + extent) / step) + count * Math.round((z + extent) / step);
        const belt = paint.mask[k]!;
        if (paint.wear[k] || belt === 6 || belt === 4 || op.roadDistance(x, z) < 7.7 || paint.cleared?.(x, z)) continue;
        const y = height(x, z);
        if (y < 0.12 || op.sites.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 30 ** 2)) continue;
        if (disturbed(cuts, x, z)) continue;
        const dx = height(x + 0.5, z) - height(x - 0.5, z),
          dz = height(x, z + 0.5) - height(x, z - 0.5),
          slope = Math.hypot(dx, dz);
        if (slope > 0.62) continue;
        const scale = (0.73 + 0.56 * hash(seed, 8, n)) * (1 - (n / group) * 0.42);
        // Fractures run down bare facets. Preserve the colour of the planet's rock, with an
        // occasional speck of its exposed cap. Grass mixes in only where the soil is level.
        const broken = belt === 3 || belt === 12 || belt === 14;
        // Thaw lines leave long beds of gravel. Sand collects in the lee, where more grass
        // survives. Bare lava and stripped shelves carry the most exposed fragments.
        const exposed =
          (broken ? 0.22 : belt === 8 ? 0.14 : belt === 10 || belt === 1 ? -0.08 : 0) +
          0.16 * (0.5 - soil.soil) +
          0.1 * Math.min(1, Math.abs(op.detail?.deposit?.[k] ?? 0) * 0.04);
        // Material catches on the sheltered face. Increase the local soil tint there, with a paler
        // exposed edge on the windward face. Keep the exact same roots, stone facets and sprite cells.
        const windward = wind.x * dx + wind.z * dz;
        if (slope > 0.35 || rock < bed.stone + exposed - 0.18 * roots || hash(seed, 10, n) < 0.07) {
          const edge = 0.15 + 0.61 * hash(seed, 11, n) + windward * 0.16;
          const colour = tone(tone(province.land[3], province.land[4], edge), paint.albedo[k]!, 0.22 - windward * 0.21);
          scree(g, x, y, z, (0.17 + 0.15 * hash(seed, 12, n)) * scale, colour, seed + n, dx, dz);
          continue;
        }
        if (province.terrain === 'cinder' && y < 4) continue;
        const row = belt === 5 ? 8 : belt === 11 && bed.row === 0 ? 4 : bed.row;
        const choice = hash(seed, 13, n && hash(seed, 14, n) < 0.31 ? n : 0);
        const type = growth(!belt && soil.wet > 0.62 ? 1 : !belt && soil.sun < 0.34 ? 2 : belt, (choice + strain) % 1);
        const shelter = belt === 8 || belt === 14 ? 0.72 : belt === 10 || belt === 12 ? 0.86 : 1;
        const h = bed.height * stature * scale * (type === 1 ? 1.29 : type === 2 ? 0.65 : 1) * shelter;
        const brightness = 0.77 + 0.16 * soil.sun + 0.14 * hash(seed, 15, n) + 0.12 * grain;
        const tint = tone(0xffffff, paint.albedo[k]!, 0.24 - windward * 0.18, brightness);
        const wear = pressed?.at(x, z);
        if (wear) {
          const burnt = wear === 2;
          sprig(
            g,
            row + type,
            x,
            y,
            z,
            h * (burnt ? 0.27 : 0.18),
            tone(tint, burnt ? 0x2c2021 : paint.albedo[k]!, burnt ? 0.93 : 0.54),
            dx,
            dz,
          );
        } else sprig(g, row + type, x, y, z, h, tint, dx, dz);
      }
    }
  }
}

/** Drawn a little past where the last of it has sunk from view. Fewer than four 64 m squares between
 *  opposite edges of the window means the same sixteen buffers serve the entire region. */
export function groundCover(
  g: Pick<G, 'cache' | 'sprite' | 'tri'>,
  op: Operation,
  paint: Planting,
  cam: Camera,
  tileX: number,
  tileZ: number,
  revision: string,
  damage?: Pick<FieldWear, 'coverCuts'> & Partial<Pick<FieldWear, 'traces'>>,
  time = 0,
) {
  const reach = sunkAt + 4;
  const dx = cam.x + op.radius - tileX * span * 2,
    dz = cam.z + op.radius - tileZ * span * 2;
  if (Math.abs(dx - span) > reach + span || Math.abs(dz - span) > reach + span) return;
  const off = (v: number) => Math.max(0, -v, v - span);
  for (let b = 0; b < 2; b++)
    for (let a = 0; a < 2; a++) {
      if (off(dx - a * span) ** 2 + off(dz - b * span) ** 2 > reach ** 2) continue;
      const i = tileX * 2 + a,
        j = tileZ * 2 + b,
        dug = damage?.coverCuts(i, j),
        pressed = damage?.traces?.cover.patch(i * span - op.radius, j * span - op.radius, time);
      g.cache(
        'ops-understory/' + ((i % 4) + (j % 4) * 4),
        () => scatter(g, op, paint, i, j, dug?.cuts, pressed),
        revision + '/' + i + '/' + j + (dug?.key ?? '') + (pressed?.key ?? ''),
        'visible',
      );
    }
}
