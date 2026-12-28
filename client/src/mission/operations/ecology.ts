import { hash } from './facades.ts';
import { habitatAt } from './biomes.ts';
import { surfacePass } from '../render/roadFilm.ts';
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
import { gridOf, random, step } from './land.ts';
import type { Operation } from './layout.ts';
import { cast } from './provinces.ts';
import { strataOf, tone, type paintField } from './groundPaint.ts';
export { earth, paintField, tone, worn } from './groundPaint.ts';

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
    let tint = tone(
      0xffffff,
      mode.albedo[nearest]!,
      0.1 + 0.12 * habitat.wet,
      0.8 + 0.1 * habitat.sun + 0.16 * cluster,
    );
    if (surfacePass && type === 0) {
      // Break the uniform row of trunks without moving any flight-grid obstacles.
      const shade = 0.7 + 0.25 * cluster + 0.064 * Math.sin(x + z);
      tint = tone(tint, age > 0.5 ? 0xf6de9b : 0x9fc6b5, 0.24, shade);
    }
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
            puddle: blend((s) => s.puddle ?? 0) * (1 - amount),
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
  const axis = backdropAxis(extent),
    side = axis.length,
    { stone, cap } = strataOf(op);
  // Use only the positions of real mesh vertices, including across the change from 16 to 32 m spacing.
  // A height is needed for the normal even when the entire cell is submerged and never draws any land.
  const heights = new Float64Array(side * side);
  for (let i = 0; i < side; i++)
    for (let j = 0; j < side; j++) {
      const x = axis[i]!,
        z = axis[j]!,
        distance = Math.max(Math.abs(x), Math.abs(z));
      if (distance >= extent) heights[i * side + j] = distance === extent ? op.height(x, z) : op.raw(x, z);
    }
  const rim = (x: number, z: number) => ({
    p: [x, op.height(x, z), z] as Point,
    s: cornerOf(op, paint, (x + extent) / step, (z + extent) / step),
  });
  type Node = ReturnType<typeof rim>;
  const nodes = new Array<Node | undefined>(side * side);
  const vertex = (i: number, j: number) => {
    const k = i * side + j,
      known = nodes[k];
    if (known) return known;
    const x = axis[i]!,
      z = axis[j]!,
      y = heights[k]!;
    if (Math.max(Math.abs(x), Math.abs(z)) === extent) return (nodes[k] = rim(x, z));
    const w = Math.max(i - 1, 0),
      e = Math.min(i + 1, side - 1),
      n = Math.max(j - 1, 0),
      s = Math.min(j + 1, side - 1);
    const west = heights[w * side + j]!,
      east = heights[e * side + j]!,
      north = heights[i * side + n]!,
      south = heights[i * side + s]!;
    const dx = (east - west) / (axis[e]! - axis[w]!),
      dz = (south - north) / (axis[s]! - axis[n]!),
      tilt = Math.sqrt(dx * dx + dz * dz);
    // Difference of gradients, so a planar hillside has zero curvature even at the change of spacing.
    const bendX = i === w || i === e ? 0 : (y - west) / (x - axis[w]!) + (y - east) / (axis[e]! - x),
      bendZ = j === n || j === s ? 0 : (y - north) / (z - axis[n]!) + (y - south) / (axis[s]! - z),
      crest = Math.max(-1, Math.min(1, 0.5 * (bendX + bendZ)));
    const grain = op.land.n(x, z, 83, 66),
      light = (0.54 * dx + 0.88 * dz + 0.4) / Math.sqrt(1 + tilt * tilt),
      shade = 0.82 + 0.34 * light + 0.19 * (grain - 0.5) + 0.11 * crest;
    const cut = sm((tilt - 0.18) * 1.9),
      high = p.terrain === 'frost' ? sm((y - 26 + grain * 21) / 42) : sm((y - 71 + grain * 38) / 110),
      rock = tone(stone, cap, 0.18 + 0.2 * grain + 0.34 * high),
      soilColour = tone(p.land[1], p.land[2], sm(grain + high));
    let hill = tone(soilColour, rock, cut, shade);
    // Fade away from the painted rim within the first few cells. Roads and yards stay on the survey.
    const u = Math.max(0, Math.abs(x) - extent),
      v = Math.max(0, Math.abs(z) - extent);
    if (u * u + v * v < 78 * 78) {
      const a = Math.max(0, Math.min(count - 1, (x + extent) / step)),
        b = Math.max(0, Math.min(count - 1, (z + extent) / step));
      hill = tone(paint.albedo[a + b * count]!, hill, sm(Math.sqrt(u * u + v * v) / 78));
    }
    const made = { p: [x, y, z] as Point, s: soil(hill, dx, dz) };
    nodes[k] = made;
    return made;
  };
  const tri = (a: Node, b: Node, c: Node) => g.ground(a.p, b.p, c.p, a.s, b.s, c.s);
  const lap = (v: number, far: number) => (Math.abs(v) === extent ? v - Math.sign(far - v) * 0.25 : v);
  for (let i = 1; i < side; i++)
    for (let j = 1; j < side; j++) {
      const x0 = axis[i - 1]!,
        x1 = axis[i]!,
        z0 = axis[j - 1]!,
        z1 = axis[j]!;
      if (x0 >= -extent && x1 <= extent && z0 >= -extent && z1 <= extent) continue;
      const k = i * side + j,
        h0 = heights[k - side - 1]!,
        h1 = heights[k - 1]!,
        h2 = heights[k - side]!,
        h3 = heights[k]!;
      if (Math.min(h0, h1, h2, h3) < 0) {
        sheet(g, lap(x0, x1), lap(z0, z1), lap(x1, x0), lap(z1, z0), [h0, h1, h2, h3]);
        if (Math.max(h0, h1, h2, h3) < -0.05) continue;
      }
      const a = vertex(i - 1, j - 1),
        b = vertex(i, j - 1),
        c = vertex(i - 1, j),
        d = vertex(i, j);
      if (x0 === extent || x1 === -extent || z0 === extent || z1 === -extent)
        backdropFaces(extent, [a, b, c, d], rim, tri);
      else {
        tri(a, c, b);
        tri(b, c, d);
      }
    }
}
