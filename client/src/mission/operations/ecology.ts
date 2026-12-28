import { biomes, habitatAt } from './biomes.ts';
import { fabric } from './rockRelief.ts';
import { backdropAxis, backdropFaces } from './outerLand.ts';
import { cutsInto, depthOf } from '../scene/fragments.ts';
import { shelter, sheltered } from './shelters.ts';
import { forestFloor } from './forestFloor.ts';
import { disturbed } from './clearance.ts';
import type { Cut } from './fieldDamage.ts';
// Shadows and the wrist survey use the same colour field as the rendered triangles.
import { cl, mix, sm, species, tau } from '../field/kit.ts';
import { plant } from '../field/understory.ts';
import { rock, crystal } from '../field/terrain.ts';
import type { FieldG, G, Point, Soil } from '../render/g.ts';
import { cornerOf, soil, type Albedo } from './fieldSoil.ts';
export { gentle, soil, earthOf } from './fieldSoil.ts';
import { hewn } from './rocks.ts';
import { lattice, stony } from './siteKit.ts';
import { hash } from './facades.ts';
import { gridOf, random, step, type XZ } from './land.ts';
import { gapTo, type Region } from './regions.ts';
import { zones, tint } from './districts.ts';
import type { Operation } from './layout.ts';
import { cast, type Terrain } from './provinces.ts';

const blend = (a: number, b: number, t: number, shade: number) =>
  Math.max(0, Math.min(255, Math.round(mix(a & 255, b & 255, t) * shade)));
export function tone(a: number, b: number, t: number, shade = 1) {
  return (blend(a >> 16, b >> 16, t, shade) << 16) | (blend(a >> 8, b >> 8, t, shade) << 8) | blend(a, b, t, shade);
}
/** What the planets of a terrain share, under the colours of their own land: worn earth, a foot trail, the shore, the
 *  gravel beside a road, and the beds a cliff shows where they are not its cap rock. */
export const earth: Record<Terrain, { bare: number; trail: number; shore: number; berm: number; bed?: number }> = {
  spore: { bare: 0x68594a, trail: 0x916649, shore: 0x655342, berm: 0x716047 },
  ocean: { bare: 0x68594a, trail: 0x916649, shore: 0x655342, berm: 0x716047 },
  frost: { bare: 0x7d8486, trail: 0x8396a0, shore: 0x728995, berm: 0x8b8985, bed: 0x8ba5c0 },
  desert: { bare: 0x9a6f48, trail: 0x916649, shore: 0x655342, berm: 0xb17c4d, bed: 0xe3a262 },
  cinder: { bare: 0x68594a, trail: 0x916649, shore: 0x492523, berm: 0x4a3932, bed: 0x934728 },
  crystal: { bare: 0x68594a, trail: 0x916649, shore: 0x655342, berm: 0x716047 },
  storm: { bare: 0x4f5361, trail: 0x6a6c7c, shore: 0x4b5268, berm: 0x5b5f6d },
};
/** Where the ground is trodden or built on, sample by sample: nothing loose lies or grows there. */
export function worn(op: Region) {
  const { count, extent } = gridOf(op),
    wear = op.reserved.slice();
  for (const line of op.trails)
    for (const v of line) wear[Math.round((v.x + extent) / step) + count * Math.round((v.z + extent) / step)] = 1;
  return wear;
}

export function paintField(op: Region) {
  const { count, extent } = gridOf(op);
  const { heights: h, land, province: p } = op;
  const albedo = new Uint32Array(h.length);
  const wear = worn(op);
  const mask = zones(op);
  const yards: Parameters<typeof gapTo>[0][] = [...op.landmarks.filter((h) => h.kind !== 'platform'), ...op.outskirts];
  const farm = op.landmarks.find((h) => h.kind === 'village');
  // How far feet and wheels have worn the ground: whole inside a yard, and gone in tongues a few metres past it.
  const used = new Float32Array(h.length);
  const stone = fabric(p, op.seed),
    home = biomes[p.id]!;
  for (const yard of yards) {
    const span = yard.radius + 32;
    const start = (v: number) => Math.max(0, Math.floor((v - span + extent) / step));
    const end = (v: number) => Math.min(count, 1 + Math.ceil((v + span + extent) / step));
    for (let j = start(yard.z); j < end(yard.z); j++)
      for (let i = start(yard.x); i < end(yard.x); i++) {
        const x = i * step - extent,
          z = j * step - extent,
          k = j * count + i;
        const gap = gapTo(yard, x, z);
        if (gap < 30) used[k] = Math.max(used[k]!, 1 - sm((gap + 5 - 34 * (land.n(x, z, 27, 611) - 0.34)) / 15));
      }
  }
  // A city's ground, a farm's and a scar's are the same on every planet.
  const cover = tint.map((colour, zone) => (zone > 3 && zone < 7 ? colour : cast(p, colour))),
    { bed } = earth[p.terrain],
    [bare, trail, coast, berm] = (['bare', 'trail', 'shore', 'berm'] as const).map((part) =>
      cast(p, earth[p.terrain][part]),
    ) as [number, number, number, number];
  const shore = land.formation === 'Lava branches' ? earth.cinder.shore : coast,
    beds = bed === undefined ? p.land[4] : cast(p, bed),
    thicket = cast(p, 0x30483b);
  for (let j = 0; j < count; j++)
    for (let i = 0; i < count; i++) {
      const idx = i + j * count,
        x = i * step - extent,
        z = j * step - extent,
        y = h[idx]!;
      const dx = (h[idx + (i < count - 1 ? 1 : 0)]! - h[idx - (i ? 1 : 0)]!) / (step * 2);
      const dz = (h[idx + (j < count - 1 ? count : 0)]! - h[idx - (j ? count : 0)]!) / (step * 2);
      const tilt = Math.sqrt(dx * dx + dz * dz),
        grain = land.grain(x, z);
      const g = land.n(x, z, 94, 392),
        shelf = Math.sin(y * 0.77 + x * 0.013 - z * 0.009 + g);
      const roots = land.habitat?.(x, z) ?? 0.45,
        field = mix(g, grain, 0.38),
        level = (y + field * 30) / 95;
      let colour = tone(
        p.land[1],
        p.land[2],
        p.terrain === 'frost' ? sm((level - 0.31) * 3) : sm((field - 0.12) * 1.26 + level * 0.23),
      );
      colour = tone(p.land[0], colour, sm((y + 4 * grain - 1) / 10));
      if (p.climate === 'rain') colour = tone(colour, thicket, sm((g + roots - 0.86) * 1.9) * 0.68);
      else colour = tone(colour, p.land[0], sm((roots - 0.26) * 2) * 0.38);
      const cut = sm((tilt - 0.28 + grain * 0.14) * 1.8);
      colour = tone(colour, tone(p.land[3], p.land[4], 0.18 + shelf * 0.12 + g * 0.17), cut);
      if (y > 75) colour = tone(colour, p.land[4], sm((y - 75) / 83) * (0.8 - cut * 0.63));
      if (y > 0 && !wear[idx]) {
        const habitat = habitatAt(op, idx, y, dx, dz, roots, grain);
        const depth = (op.detail?.deposit?.[idx] ?? 0) / 100;
        const peat = p.climate === 'rain' ? sm((habitat.wet - 0.46) * 2.6) * (1 - 0.62 * habitat.sun) : 0;
        // Moss establishes on the damp, shaded side of exposed beds. On dry,
        // bare faces the fresh scar shows through a trail of fallen material.
        const moss = peat * sm((grain - 0.15) * 2.6) * (1 - 0.6 * cut);
        const faded = sm((0.55 - habitat.soil) * 2 + 0.43 * habitat.sun);
        const stain = sm((habitat.wet + grain - 0.77) * 1.43);
        const mineral = depth < 0 ? beds : home.sediment;
        const weathering = cl(0.29 * faded + 0.5 * sm(Math.abs(depth) * 3.4) + stain * 0.12);
        colour = tone(colour, mineral, weathering, 1 - 0.1 * stain - 0.08 * peat);
        if (moss > 0) colour = tone(colour, thicket, 0.59 * moss);
      }
      const zone = mask[idx]!;
      const worn = used[idx]!;
      if (zone && zone !== 6)
        colour = tone(
          colour,
          cover[zone]!,
          (zone === 5 ? 0.62 : zone === 4 ? 0.76 : zone === 2 ? 0.5 : zone === 8 ? 0.79 : 0.38) * (1 - 0.5 * cut),
        );
      if (zone === 4 && farm) colour = cropped(farm, x, z, colour);
      if (worn) colour = tone(colour, bare, 0.65 * worn);
      if (wear[idx] === 1 || wear[idx] === 3) colour = tone(colour, trail, 0.46);
      // Bedding follows a gently folded plane through the slopes. Use wide layers on
      // very steep ground so each band spans several four-metre samples.
      if (cut > 0) {
        const age = (op.detail?.grain[idx] ?? 128) / 255;
        const rise = stone.planes(x, y, z, age - 0.5) * 39.5 + 3 * grain;
        const band = 0.5 + 0.5 * Math.sin(0.152 * rise + 0.88 * Math.sin(rise * 0.05));
        const exposed = sm((band - 0.38) * 2.1) * sm((grain - 0.205) * 2.65);
        const seam = sm((0.26 - band) * 4);
        colour = tone(colour, beds, cut * exposed * (p.terrain === 'desert' ? 0.4 : 0.24), 1 - cut * 0.19 * seam);
      }
      const trace = land.runoff?.flow[(j + 16) * (count + 32) + i + 16] ?? 0;
      if (trace && y > 0 && op.lanes[idx]! > 12 && !op.reserved[idx]) {
        const erosion = sm(((trace >>> 8) - 9) / 39),
          sediment = ((trace >>> 4) & 15) / 15;
        colour = tone(colour, shore, 0.48 * sediment + 0.24 * erosion, 1 - 0.2 * erosion);
      }
      if (zone !== 6 && y < 6) {
        const bank = sm((4.8 + 4.5 * (grain - 0.5) - y) * 0.38);
        colour = tone(colour, shore, 0.55 * bank, 1 - 0.23 * bank);
      }
      // Dust and disturbed earth continue past the shoulder in irregular patches,
      // tapering to the local soil before the trees and undergrowth close in.
      const verge = op.lanes[idx]!;
      if (verge < 20 && zone !== 6 && y > 1) {
        const blend = sm((14.5 + 8 * (grain - 0.5) - verge) * 0.14) * (1 - cut);
        colour = tone(colour, berm, 0.53 * blend);
      }
      // Sweep back towards the local solar bearing. Narrow crevices stay in shade.
      let occlusion = 0;
      for (let k = 2; k <= 42 && j >= k && i >= k * 0.56; k += k < 9 ? 2 : 4) {
        const peak = h[idx - k * count - Math.round(k * 0.56)]!;
        occlusion = Math.max(occlusion, (peak - y) / ((k + 1) * step) - 0.26);
      }
      const lambert = (0.54 * dx + 0.88 * dz + 0.4) / Math.sqrt(1 + tilt * tilt);
      const factor =
        (0.82 + 0.34 * lambert + 0.22 * (grain - 0.5) + cut * 0.043 * shelf) * (1 - 0.27 * cl(occlusion * 2.2));
      albedo[idx] = tone(colour, colour, 0, factor);
    }
  return { albedo, wear, mask };
}

// The land round a town is let in strips. Each has its own crop, and a dark balk of grass divides it from the next.
const crops = [0xb0985a, 0x8f9046, 0x6f5a3c, 0xa88a44, 0x76823f, 0x7d6a48] as const;
function cropped(farm: XZ & { angle: number; seed: number }, x: number, z: number, under: number): number {
  const c = Math.cos(farm.angle),
    s = Math.sin(farm.angle);
  const u = (x - farm.x) * c + (z - farm.z) * s,
    v = (z - farm.z) * c - (x - farm.x) * s;
  const row = Math.floor(v / 44),
    along = u / (52 + 22 * hash(farm.seed, row)) + 5 * hash(farm.seed, row, 1),
    plot = Math.floor(along);
  const edge = Math.min(v / 44 - row, 1 - v / 44 + row) * 44,
    side = Math.min(along - plot, 1 - along + plot) * 60;
  const crop = tone(under, crops[Math.floor(hash(farm.seed, row, 2, plot) * crops.length)]!, 0.78);
  return tone(crop, 0x47542f, 0.72 * (1 - sm(Math.min(edge, side) / 5.5)));
}

/** A squad's glades are exact circles. They leave the neighbouring grass and the wear map alone. */
export type Planting = ReturnType<typeof paintField> & { cleared?: (x: number, z: number) => boolean };

export type Raise = (x: number, z: number, span: number, high: number) => void;

/** The same seeded placements feed the landscape and the flight grid. Survey mode skips the art, shade and
 *  triangles and keeps the full-grown outlines even if a later order clears a tree. */
export function growth(
  op: Operation,
  paint: Pick<Planting, 'mask' | 'wear' | 'cleared'>,
  a: number,
  b: number,
  size: number,
  mode:
    | { raise: Raise; eye?: boolean }
    | { g: FieldG; albedo: Uint32Array; distant: boolean; cuts: readonly Cut[] | undefined },
) {
  const surveying = 'raise' in mode;
  const g = surveying ? undefined : mode.g,
    distant = !surveying && mode.distant,
    cuts = surveying ? undefined : mode.cuts;
  const { count, extent } = gridOf(op);
  const { province, land } = op;
  const r = random(op.seed + a * 301 + b * 7393);
  // The field kit's loose stones and crystal spikes put their two foot
  // vertices first on each side quad. Extend the hidden skirt on the low
  // side of a cut so the open underside cannot show through it.
  const sunk = ([x, y, z]: Point): Point => [x, Math.min(y, op.height(x, z) - 0.52), z];
  const rooted: Pick<G, 'quad' | 'tri' | 'rod'> = {
    quad(a, b, c, d, col) {
      g?.quad(sunk(a), sunk(b), c, d, col);
    },
    tri(a, b, c, col) {
      g?.tri(a, b, c, col);
    },
    rod(a, b, width, col, n) {
      g?.rod(a, b, width, col, n);
    },
  };
  // Loose stones and crystals draw from the field kit's generator too. Always finish the shape,
  // even when an order cleared it, so that the next untouched shape keeps its original seed.
  const omit: typeof rooted = { quad() {}, tri() {}, rod() {} };
  const spiked = lattice(rooted);
  const loose: typeof rooted = {
    ...rooted,
    quad: (a, b, c, d, col) => rooted.quad(a, b, c, d, stony(col)),
    tri: (a, b, c, col) => rooted.tri(a, b, c, stony(col)),
  };
  // Bake contact shade into the corners, instead of laying a nearly coplanar triangle under a trunk. The tile's rim
  // stays clear, because the next tile lights the same corners and knows nothing of this one's trees.
  const shade = new Float32Array(surveying ? 0 : (size + 1) ** 2);
  const shadow = (x: number, z: number, width: number, amount: number) => {
    if (surveying) return;
    const u = (x + extent) / step - a,
      v = (z + extent) / step - b,
      reach = Math.min(2.8, 0.88 + width * 0.099);
    for (let j = Math.max(1, Math.ceil(v - reach)); j < Math.min(size, v + reach); j++) {
      for (let i = Math.max(1, Math.ceil(u - reach)); i < Math.min(size, u + reach); i++) {
        const k = j * (size + 1) + i;
        const d = ((i - u) ** 2 + (j - v) ** 2) / (reach * reach);
        shade[k] = Math.max(shade[k]!, amount * (1 - d));
      }
    }
  };
  // Three scales of colony. A plant can survive only where its roots, slope and moisture agree.
  const wild = province.terrain === 'spore' || province.terrain === 'ocean',
    infested = province.terrain === 'crystal';
  // The candidate count, RNG calls, and the shape of every rock, tree and
  // crystal remain identical on either side of the view-distance threshold.
  const floor = surveying ? undefined : forestFloor(op, paint, mode.g, cuts, a, b, size, distant);
  const feature = shelter(
    op,
    paint.wear,
    a * step - extent,
    b * step - extent,
    size * step,
    a / size + ((count - 1) * b) / (size * size),
  );
  if (feature && surveying && mode.eye)
    mode.raise(feature.x, feature.z, feature.width + 4, feature.y + feature.rise + 4);
  // Bake the dark core of the sheltered ground at both detail levels.
  if (feature) shadow(feature.x, feature.z, 2 * (feature.width + feature.depth), feature.shape === 'ledge' ? 0.3 : 0.5);
  const density = wild ? 364 : infested ? 123 : 97;
  const vent = op.sites.find((v) => v.kind === 'siphon')!;
  for (let k = 0; k < density; k++) {
    const x = (a + r() * size) * step - extent,
      z = (b + r() * size) * step - extent;
    const y = op.height(x, z),
      lane = op.roadDistance(x, z);
    if (lane < 7.7 || y < -0.15 || sheltered(feature, x, z, 1.5)) continue;
    const nearest = Math.round((x + extent) / step) + Math.round((z + extent) / step) * count;
    if (paint.wear[nearest] || op.sites.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 30 ** 2)) continue;
    const cleared = paint.cleared?.(x, z);
    const belt = paint.mask[nearest]!;
    if (belt === 4 || belt === 6) continue;
    const roots = land.habitat?.(x, z) ?? 0.45,
      q = cl(land.n(x, z, 84, 392) + 0.54 * (roots - 0.45)),
      cluster = land.grain(x, z);
    const east = (op.height(x + 2, z) - op.height(x - 2, z)) * 0.25;
    const south = (op.height(x, z + 2) - op.height(x, z - 2)) * 0.25;
    const slope = Math.abs(east) + Math.abs(south);
    const age = (op.detail?.grain[nearest] ?? 0) / 255;
    if (age && slope > 0.42) floor?.talus(k, x, z, age);
    const axis =
      belt === 5 || (infested && cluster > 0.52) || (Math.hypot(vent.x - x, vent.z - z) < 88 && cluster > 0.32);
    if (axis && r() < 0.12 && lane > 13 && slope < 0.82) {
      const height = 3 + 14 * r() ** 2 + (infested ? 8 * q : 0);
      if (!cleared) shadow(x, z, height * 0.4, 0.26);
      for (let t = 0; t < 3; t++) {
        const u = x + (r() - 0.5) * 5,
          v = z + (r() - 0.5) * 5,
          H = height * (t === 0 ? 1 : 0.18 + r() * 0.56),
          radius = H * (0.082 + r() * 0.09),
          dx = H * (0.42 - r() * 0.57),
          dz = H * (r() - 0.4) * 0.53;
        if (surveying) {
          if (H > (mode.eye ? 1.1 : 5))
            mode.raise(u + dx / 2, v + dz / 2, Math.max(Math.abs(dx), Math.abs(dz)) / 2 + radius, op.height(u, v) + H);
          continue;
        }
        const pen = cleared || paint.cleared?.(u, v) ? omit : spiked;
        crystal(pen as G, u, op.height(u, v) - 0.38, v, H, radius, dx, dz, t === 0);
      }
      continue;
    }
    if (province.terrain === 'storm' && k % 23 === 9 && slope < 0.6) {
      // Where lightning went to ground it left a stand of glass, with the soil round it burnt.
      if (!cleared) shadow(x, z, 4.6, 0.42);
      for (let t = 0; t < 4; t++) {
        const [u, v, tall] = [x + (r() - 0.5) * 1.7, z + (r() - 0.5) * 1.7, 0.7 + r() * 2.1];
        const foot: Point = [u, op.height(u, v) - 0.3, v];
        (cleared || paint.cleared?.(u, v) || surveying ? omit : mode.g).rod(
          foot,
          [u + (r() - 0.5) * tall, y + tall, v + (r() - 0.5) * tall],
          0.05 + r() * 0.08,
          0xb4c3ea,
          4,
        );
      }
      continue;
    }
    if (slope < 1.21 && k % 7 === 0 && (slope > 0.43 || cluster > 0.6 || (!wild && r() < 0.6))) {
      const w = Math.min(lane - 6, 0.66 + r() ** 2 * (slope > 0.65 ? 7 : 3.6));
      if (!cleared) shadow(x, z, w, 0.19);
      if (w > 1.5 && province.terrain !== 'spore' && province.terrain !== 'ocean') {
        const top = province.terrain === 'frost' ? cast(province, 0xc4dbe0) : province.land[4];
        const h =
            w *
            (0.48 + Math.min(slope, 1.8) * 0.44) *
            (province.terrain === 'desert' ? 1.85 : province.terrain === 'storm' ? 1.7 : 1),
          color = province.land[3],
          tilt = r() * 0.36;
        const pt = (i: number, m: number, y0: number): Point => {
          const angle = (i * tau) / 6 + 0.3;
          m *= 0.9 + 0.21 * Math.sin(angle * 2 + z);
          return [
            x + Math.cos(angle) * m * w + y0 * tilt,
            y + y0 + 0.1 * Math.sin(angle) * m * w,
            z + Math.sin(angle) * w * 0.78 * m,
          ];
        };
        const ring = (m: number, up: number) => Array.from({ length: 6 }, (_, j) => pt(j, m, up));
        const shades = Array.from({ length: 6 }, () => [r() * 0.22, 0.35 + r() * 0.2]);
        if (surveying) {
          if (h > (mode.eye ? 1.1 : 4)) mode.raise(x + (h * tilt) / 2, z, w * 1.3 + (h * tilt) / 2, y + h + w * 0.12);
          continue;
        }
        const layers = [ring(1, -w * 0.84).map(sunk), ring(0.83, h * 0.68), ring(0.61, h)];
        const ink = (layer: number, side: number, shade: number) => tone(color, top, shades[side]![layer - 1]!, shade);
        if (!cleared) hewn(mode.g, layers, ink, top, a * 301 + b * 73 + k, distant);
      } else {
        const h = w * (0.48 + r() * 0.8);
        if (surveying) {
          if (h > (mode.eye ? 1.1 : 4)) mode.raise(x, z, w * 1.3, y + h * 1.14);
        } else rock((cleared ? omit : loose) as G, x, y - w * 0.21, z, w, h, w * 0.86, true);
      }
      continue;
    }
    if (
      slope > 0.88 ||
      (!axis &&
        ((!wild && q < 0.47) ||
          (province.terrain === 'frost' && y > 36) ||
          (province.terrain === 'cinder' && r() < 0.68)))
    )
      continue;
    const grove =
      (wild || belt === 11) && (q > 0.32 || belt === 2) && (!axis || r() < 0.22) && y > 2 && y < 86 && slope < 0.51;
    const row = axis ? 8 : wild && y < 77 && belt !== 11 ? 0 : 4;
    const type =
      row +
      ((grove && r() < (belt === 2 ? 0.79 : belt === 1 ? 0.13 : 0.4)) || (!wild && r() < 0.14)
        ? 0
        : y < 4
          ? 1
          : 1 + Math.floor(r() * 3));
    const sp = species[type]!;
    const habitat = habitatAt(op, nearest, y, east, south, roots, cluster);
    const tree = type % 4 === 0;
    const scale = axis ? 1 : 0.8 + 0.21 * habitat.flora;
    const h = sp.meters * (belt === 2 ? 1.35 : 1) * (0.65 + r() * 0.92) * (tree ? 1.05 + q : 1.3) * scale;
    // Keep the seed stream independent of culling, damage, and the quality setting.
    if (!axis && hash(op.seed + nearest, k, 399) > 0.52 + 0.53 * habitat.flora) continue;
    if (age && type % 4 === 0) floor?.stand(k, x, z, h, type, age);
    // Consume the whole site's sequence before a crater takes a root and its contact shade.
    if (y <= 0 || cleared || disturbed(cuts, x, z)) continue;
    const dx = op.height(x + 0.5, z) - op.height(x - 0.5, z),
      dz = op.height(x, z + 0.5) - op.height(x, z - 0.5);
    if (Math.hypot(dx, dz) > 0.88) continue;
    const w = (h * sp.rect[2]) / sp.rect[3];
    if (type % 4 === 0) shadow(x + w * 0.08, z + w * 0.13, w, 0.32);
    // Only omit plants after the wind shader has brought them below the soil.
    if (distant && h < 3.4) continue;
    if (surveying) {
      if (h > (mode.eye ? 1.1 : 5)) mode.raise(x, z, w * 0.55, y + h);
      continue;
    }
    const tint = tone(
      0xffffff,
      mode.albedo[nearest]!,
      0.1 + 0.12 * habitat.wet,
      0.8 + 0.1 * habitat.sun + 0.16 * cluster,
    );
    const stature = age && type % 4 !== 0 && h < 3.4 ? h * (0.62 + 0.38 * age) : h;
    plant(mode.g, type, x, y, z, stature, tint, dx, dz);
  }
  return shade;
}

export function groundTile(
  g: FieldG,
  op: Operation,
  paint: Planting,
  a: number,
  b: number,
  size: number,
  distant = false,
  cuts?: readonly Cut[],
  fine = !distant,
) {
  const { count, extent } = gridOf(op),
    { heights } = op;
  const shade = growth(op, paint, a, b, size, { g, albedo: paint.albedo, distant, cuts });
  let [shallow, deep] = [false, false];
  const soils = Array.from({ length: (size + 1) ** 2 }, (_, k) =>
    cornerOf(op, paint, a + (k % (size + 1)), b + Math.floor(k / (size + 1)), 1 - shade[k]!),
  );
  const [west, north] = [a * step - extent, b * step - extent],
    cut = cuts?.filter((p) => cutsInto(p, west, north, west + size * step, north + size * step)) ?? [];
  for (let j = b; j < b + size; j++)
    for (let i = a; i < a + size; i++) {
      const n = j * count + i,
        x = i * step - extent,
        z = j * step - extent;
      const u: Point = [x, heights[n]!, z],
        v: Point = [x + step, heights[n + 1]!, z],
        w: Point = [x, heights[n + count]!, z + step],
        q: Point = [x + step, heights[n + count + 1]!, z + step];
      const h = Math.min(u[1], v[1], w[1], q[1]);
      if (h < 0) {
        deep = true;
        shallow ||= Math.max(u[1], v[1], w[1], q[1]) > -shelf;
      }
      if (Math.max(u[1], v[1], w[1], q[1]) < -0.05) continue;
      const k = (j - b) * (size + 1) + i - a,
        su = soils[k]!,
        sv = soils[k + 1]!,
        sw = soils[k + size + 1]!,
        sq = soils[k + size + 2]!;
      // A 2.6 m blast is smaller than the 4 m grid. Refine the two
      // original triangles locally so even a strike between vertices cuts
      // the visible ground. Boundary vertices sample the same height plane.
      const near = cut.length ? cut.filter((p) => cutsInto(p, x, z, x + step, z + step)) : cut;
      if (near.length) {
        const at = (a: number, b: number): Point => {
          const x = u[0] + a * 0.4,
            z = u[2] + b * 0.4;
          return [x, op.height(x, z) - depthOf(near, x, z), z];
        };
        // The corners' own blend across the cell's two triangles, darkened to slag by the depth of the cut.
        const soilAt = (a: number, b: number, [x, , z]: Point): Soil => {
          const p = a / 10,
            q = b / 10;
          const blend = (of: (s: Soil) => number) =>
            p + q <= 1
              ? of(su) * (1 - p - q) + of(sv) * p + of(sw) * q
              : of(sq) * (p + q - 1) + of(sv) * (1 - q) + of(sw) * (1 - p);
          const light = [0, 1, 2].map((c) => blend((s) => s.light[c]!));
          const inset = depthOf(near, x, z);
          const slag = tone(0x694330, 0x241e1b, Math.min(1, inset * 4), 0.91 + 0.1 * Math.sin(x * 39 + z * 134));
          const burnt = [16, 8, 0].map((n) => ((slag >> n) & 255) / 255);
          const amount = Math.max(0, Math.min(1, inset * 21));
          return {
            light: light.map((v, c) => mix(v, burnt[c]!, amount)) as [number, number, number],
            slope: su.slope * (1 - amount),
            sun: blend((s) => s.sun),
          };
        };
        const nodes = Array.from({ length: 121 }, (_, k) => {
          const [a, b] = [k % 11, Math.floor(k / 11)],
            p = at(a, b);
          return { p, s: soilAt(a, b, p) };
        });
        for (let b = 0; b < 10; b++)
          for (let a = 0; a < 10; a++) {
            const k = b * 11 + a,
              [left, right, back, end] = [nodes[k]!, nodes[k + 1]!, nodes[k + 11]!, nodes[k + 12]!];
            g.ground(left.p, back.p, right.p, left.s, back.s, right.s);
            g.ground(right.p, back.p, end.p, right.s, back.s, end.s);
          }
        continue;
      }
      const lift = fine && op.detail?.lift[n];
      if (lift) {
        const middle: Soil = {
          light: sv.light.map((c, i) => (c + sw.light[i]!) * (0.5 + lift * 0.002)) as [number, number, number],
          slope: (sv.slope + sw.slope) / 2,
          sun: (sv.sun + sw.sun) / 2,
        };
        const p: Point = [x + 2, (v[1] + w[1]) / 2 + lift * 0.01, z + 2];
        g.ground(u, w, p, su, sw, middle);
        g.ground(w, q, p, sw, sq, middle);
        g.ground(q, v, p, sq, sv, middle);
        g.ground(v, u, p, sv, su, middle);
        continue;
      }
      g.ground(u, w, v, su, sw, sv);
      g.ground(v, w, q, sv, sw, sq);
    }
  // Open water is one sheet, a hand wider than its tile so that no seam opens against a tile laid finer. A tile with a
  // shore is laid as fine as its land, and every corner knows how deep it lies.
  const at = (i: number) => i * step - extent;
  if (deep && !shallow)
    sheet(g, at(a) - 0.25, at(b) - 0.25, at(a + size) + 0.25, at(b + size) + 0.25, Array<number>(4).fill(-shelf));
  if (shallow)
    for (let j = b; j < b + size; j++)
      for (let i = a; i < a + size; i++) {
        const n = j * count + i,
          under = [n, n + 1, n + count, n + count + 1].map((k) => heights[k]!);
        if (Math.min(...under) < 0) sheet(g, at(i), at(j), at(i + 1), at(j + 1), under);
      }
}

/** How far down the ground still shows through water, or cools lava, in metres. */
const shelf = 5;
/** Still water from one corner to the other, over ground as low as `under` at (x0, z0), (x1, z0), (x0, z1) and
 *  (x1, z1). */
function sheet(g: FieldG, x0: number, z0: number, x1: number, z1: number, under: readonly number[]) {
  const corner = (k: number): Soil => ({
    light: [Math.max(0, Math.min(2, 1 + under[k]! / shelf)), 0, 0],
    slope: 0,
    sun: 1,
  });
  const [a, b, c, d] = [corner(0), corner(1), corner(2), corner(3)];
  g.ground([x0, 0, z0], [x0, 0, z1], [x1, 0, z0], a, c, b);
  g.ground([x1, 0, z0], [x0, 0, z1], [x1, 0, z1], b, c, d);
}

/** The land past the survey's edge, in steps of 16 m and then 32. Against the edge it takes in every corner of the
 *  ground inside, so no gap opens between the two. */
export function backdrop(g: FieldG, op: Operation, paint: Albedo) {
  const { province: p } = op,
    { extent, count } = gridOf(op);
  const inside = (x: number, z: number) => Math.abs(x) <= extent && Math.abs(z) <= extent;
  const high = (x: number, z: number) => (inside(x, z) ? op.height(x, z) : op.raw(x, z));
  const nodes = new Map<string, { p: Point; s: Soil }>();
  // The survey's own ground runs on past its edge and fades into bare rock, so the border draws no line.
  const node = (x: number, z: number) => {
    const key = x + '/' + z,
      known = nodes.get(key);
    if (known) return known;
    const y = high(x, z);
    const cell = (v: number) => Math.round(cl((v + extent) / (2 * extent)) * (count - 1));
    const [i, j] = [cell(x), cell(z)];
    const past = Math.hypot(Math.max(0, Math.abs(x) - extent), Math.max(0, Math.abs(z) - extent));
    const bare = () => {
      const shade = 0.67 + 0.4 * op.land.n(x, z, 83, 66),
        rock = tone(p.land[3], p.land[4], sm((y - 125) / 210), shade);
      return soil(
        tone(paint.albedo[i + j * count]!, rock, sm(past / 260)),
        (high(x + 16, z) - high(x - 16, z)) / 32,
        (high(x, z + 16) - high(x, z - 16)) / 32,
      );
    };
    const made = { p: [x, y, z] as Point, s: past ? bare() : cornerOf(op, paint, i, j) };
    nodes.set(key, made);
    return made;
  };
  type Node = ReturnType<typeof node>;
  const tri = (a: Node, b: Node, c: Node) => g.ground(a.p, b.p, c.p, a.s, b.s, c.s);
  const axis = backdropAxis(extent);
  for (let i = 1; i < axis.length; i++)
    for (let j = 1; j < axis.length; j++) {
      const [x0, x1, z0, z1] = [axis[i - 1]!, axis[i]!, axis[j - 1]!, axis[j]!];
      if (inside(x0, z0) && inside(x1, z1)) continue;
      const corners = [node(x0, z0), node(x1, z0), node(x0, z1), node(x1, z1)] as const;
      const under = corners.map((v) => v.p[1]);
      if (Math.min(...under) < 0) {
        // A hand under the survey's own water, as a sheet of its own steps finer along the edge.
        const lap = (v: number, far: number) => (Math.abs(v) === extent ? v - Math.sign(far - v) * 0.25 : v);
        sheet(g, lap(x0, x1), lap(z0, z1), lap(x1, x0), lap(z1, z0), under);
        if (Math.max(...under) < -0.05) continue;
      }
      backdropFaces(extent, corners, node, tri);
    }
}
