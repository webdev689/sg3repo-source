import { roadside } from './roadside.ts';
import { gridOf, random, noise, step, type XZ } from './land.ts';
import { mix, sm, species } from '../field/kit.ts';
import { plant } from '../field/understory.ts';
import type { FieldG, G, Point, Soil } from '../render/g.ts';
import type { Operation, Road } from './layout.ts';
import { tone, type Planting } from './ecology.ts';
import { disturbed, footpath } from './clearance.ts';
import type { Cut } from './fieldDamage.ts';
import { roadPainting, roadStyle, type RoadStyle } from './roadWear.ts';
import { provinces } from './provinces.ts';

export { roadStyle } from './roadWear.ts';

type SurfacePoint = (t: number, across: number, lift?: number) => Point;

// A chip sits on its actual triangle instead of balancing a horizontal box on a gradient.
function chip(g: G, at: SurfacePoint, r: () => number, x: number, t: number, size: number, aggregate: number) {
  const a = at(t - size * 0.25, x - size * 0.96, 0.003),
    b = at(t - size * 0.18, x + size, 0.003),
    c = at(t + size * 0.29, x, 0.003);
  const top = at(t, x + size * (r() - 0.5), 0.012 + size * 0.44);
  g.tri(a, b, top, tone(aggregate, 0x11151a, 0.37));
  g.tri(b, c, top, tone(aggregate, 0x232529, 0.18));
  g.tri(c, a, top, tone(aggregate, 0xe1d4b7, 0.13));
}

/** The ground's own colour at a place, so whatever is worn into it starts from there. */
type Soiled = (x: number, z: number) => number;

// The roots on a shoulder follow the same torn edge as the paving.
function profile(road: Road, seed: number, index: number, op?: Operation) {
  const { line, minor } = road;
  const world = op?.province ?? provinces[0];
  const pavingStyle: RoadStyle = op
    ? roadStyle(op, road, index)
    : line.some((p) => p.bridge)
      ? 'Causeway'
      : minor
        ? 'Gravel'
        : 'Freight';
  const mud = pavingStyle === 'Twin track',
    gravel = pavingStyle === 'Gravel',
    broken = pavingStyle === 'Broken asphalt';
  const loose = mud || gravel;
  const seedId = seed + Math.imul(index + 1, 9021);
  const r = random(seedId),
    n = noise(seedId);
  const wild = random(seedId ^ 0xd1bf47ac);
  const edge = minor ? 3.5 : 5;
  const aggregate = tone(world.land[4], 0x908374, 0.53);
  const shoulder = tone(world.land[0], 0x705645, 0.57);
  const wet = world.climate === 'rain';
  const end = Math.max(2, line.length - (minor ? 5 : 0));
  // Approaches at a junction may overlap. Give each a precise order
  // only on its level junction apron. Away from the apron all roads return to
  // the same grade. Never offset an entire link by its global array index.
  const phase = (node: number) => {
    if (!op) return 0;
    const entries = op.roads.filter((r) => !r.street && (r.from === node || r.to === node));
    const rank = entries.indexOf(road);
    return entries.length < 2 || rank < 0 ? 0 : (rank / (entries.length - 1) - 0.5) * 0.04;
  };
  const firstJoin = phase(road.from),
    lastJoin = phase(road.to);
  // The first and last twelve metres of the painted strip blend into shared
  // junction aggregate. Reflect the middle 104 m, pinning every seam to a
  // common texel. An odd number of lengths always ends on the far apron.
  const limit = end - 1,
    head = Math.min(3, limit * 0.25),
    body = limit - 2 * head;
  const repeats = 1 + 2 * Math.floor(body / 52);
  const textureAt = (i: number) => {
    if (i <= head) return (i / head) * 0.09375;
    if (i >= limit - head) return 1 - ((limit - i) / head) * 0.09375;
    // Turn the UV at an actual sample. Reflecting between two samples of a
    // mirrored run can collapse four metres to a single texel row.
    const row = i - head;
    const k = Math.min(repeats - 1, Math.floor(((row + 0.499999) / body) * repeats));
    const from = Math.round((k * body) / repeats),
      to = Math.round(((k + 1) * body) / repeats);
    const fraction = body < 1 ? 0.5 : (row - from) / (to - from);
    return 0.09375 + 0.8125 * (k % 2 ? 1 - fraction : fraction);
  };
  const samples = line.map((v, i) => {
    const a = line[i - 1] ?? v,
      b = line[i + 1] ?? v;
    const dx = b.x - a.x,
      dz = b.z - a.z,
      d = Math.hypot(dx, dz) || 1;
    const deck = v.bridge || !!a.bridge || !!b.bridge;
    const wear = deck ? 0 : sm(Math.min(i, end - i - 1) / 6);
    const distress = sm((n(i, 3, 9, 1) - 0.12) * 1.26);
    const cut = (side: number) => {
      const tooth = 0.45 * distress + 0.28 * n(i, side, 3, 3) + 0.27 * r();
      const loss = mud
        ? 0.2 + 0.21 * tooth
        : gravel
          ? 0.046 + 0.23 * tooth
          : broken
            ? 0.034 + 0.31 * tooth ** 2
            : 0.015 + 0.064 * tooth;
      return edge * (1 - loss * wear);
    };
    const left = cut(-1),
      right = cut(1);
    const p = (u: number, h = 0): Point => [
      v.x + (dz * u) / d,
      v.y + 0.06 + firstJoin * sm((7 - i) / 3) + lastJoin * sm((i - limit + 7) / 3) + h,
      v.z - (dx * u) / d,
    ];
    // Mirrored UV motion avoids a jump where the sampled trace wraps.
    const uv = textureAt(Math.min(i, limit));
    const apron = (lane: number) =>
      lane + (loose ? 0.32 : 0.18) + (0.24 + r() ** 2 * (mud ? 1.94 : gravel ? 1.65 : broken ? 1.45 : 0.72)) * wear;
    const flanks = [apron(left), apron(right)];
    // The rough outside skirt ends just below the actual graded ground. A
    // shallow berm follows it down, including where the alignment meets a pad.
    const vergePoint = (u: number, outer: boolean): Point => {
      const [x, y, z] = p(u),
        ground = op?.height(x, z) ?? y - 0.28;
      return [
        x,
        outer ? Math.min(ground - 0.095, y - 0.18) : Math.min(y - 0.055, Math.max(y - 0.18, ground + 0.075)),
        z,
      ];
    };
    return { p, uv, left, right, distress, flanks, deck, vergePoint };
  });
  return { samples, end, world, pavingStyle, loose, mud, broken, gravel, shoulder, aggregate, wet, r, wild, edge };
}

/** Index rooted plants by terrain tile. Paving stays cached when a blast takes the verge out,
 * and rebuilding a cell need only visit its own shoulders. */
export function verges(op: Operation, paint: Planting) {
  type Stem = { slot: number; x: number; y: number; z: number; h: number; tint: number; dx: number; dz: number };
  const stands = new Map<number, Stem[]>();
  const { extent, count } = gridOf(op);
  op.roads.forEach((road, index) => {
    if (road.street || road.line.length < 2) return;
    const { samples, end, world, loose, broken, shoulder, wet, wild, edge } = profile(road, op.seed, index, op);
    for (let i = 4; i < end - 3; i++) {
      const a = samples[i - 1]!,
        b = samples[i]!;
      const age = mix(a.distress, b.distress, 0.5);
      for (const side of [-1, 1]) {
        // Flora grows from the same graded earth as the adjacent biome. Keep it away
        // from the intersection itself, but let sedge spread onto a neglected verge.
        if (
          !a.deck &&
          !b.deck &&
          wild() < (wet ? 0.75 : world.terrain === 'frost' ? 0.14 : 0.36) * (loose || broken ? 1 : 0.47)
        ) {
          const x = side * a.flanks[side < 0 ? 0 : 1]!,
            y = side * b.flanks[side < 0 ? 0 : 1]!;
          const row = wet ? 0 : world.terrain === 'crystal' ? 8 : 4;
          const stems = 1 + Math.floor(wild() * (wet ? 5 : 3));
          for (let k = 0; k < stems; k++) {
            const slot = row + (wild() < 0.26 ? 2 : 3);
            const sp = species[slot]!;
            const t = wild(),
              delta = (loose ? -0.32 : 0.05) + wild() ** 1.9 * 2.4;
            const from = a.p(x + side * delta),
              to = b.p(y + side * delta);
            const px = mix(from[0], to[0], t),
              pz = mix(from[2], to[2], t);
            const ground = op.height(px, pz);
            const h = sp.meters * (0.61 + 0.97 * wild());
            if (ground <= 0 || Math.max(Math.abs(px), Math.abs(pz)) >= extent || op.roadDistance(px, pz) <= edge)
              continue;
            const cell = Math.round((px + extent) / step) + Math.round((pz + extent) / step) * count;
            const belt = paint.mask[cell];
            if (
              paint.wear[cell] ||
              belt === 4 ||
              belt === 6 ||
              paint.cleared?.(px, pz) ||
              op.sites.some((p) => (p.x - px) ** 2 + (p.z - pz) ** 2 < 30 ** 2)
            )
              continue;
            const dx = op.height(px + 0.5, pz) - op.height(px - 0.5, pz),
              dz = op.height(px, pz + 0.5) - op.height(px, pz - 0.5);
            if (Math.hypot(dx, dz) > 0.72) continue;
            const id = Math.floor((px + extent) / 128) + Math.floor((pz + extent) / 128) * (extent / 64);
            const bucket = stands.get(id) ?? [];
            bucket.push({
              slot,
              x: px,
              y: ground,
              z: pz,
              h,
              tint: tone(0xffffff, shoulder, 0.18 + 0.07 * age),
              dx,
              dz,
            });
            stands.set(id, bucket);
          }
        }
      }
    }
  });
  return (g: Pick<G, 'sprite'>, id: number, cuts?: readonly Cut[]) => {
    const stems = stands.get(id);
    if (stems)
      for (const { slot, x, y, z, h, tint, dx, dz } of stems)
        if (!disturbed(cuts, x, z)) plant(g, slot, x, y, z, h, tint, dx, dz);
  };
}

/** Cup washboards, narrow the surviving asphalt and let loose earth carry a ragged
 * shoulder down onto the graded terrain. Keep the full width at joints and bridges. */
export function paving(
  g: FieldG,
  road: Road,
  seed: number,
  index: number,
  op?: Operation,
  painting = roadPainting,
  earth: (x: number, z: number) => Soil = () => ({ light: [0.4, 0.4, 0.4], slope: 0, sun: 1 }),
) {
  const { line, minor } = road;
  if (line.length < 2) return;
  const { samples, end, world, pavingStyle, loose, mud, broken, gravel, shoulder, aggregate, r } = profile(
    road,
    seed,
    index,
    op,
  );
  const sheet = painting(world, pavingStyle);
  const verge = mud ? sheet : painting(world, 'Gravel');
  for (let i = 1; i < end; i++) {
    const a = samples[i - 1]!,
      b = samples[i]!,
      bridge = line[i]!.bridge || line[i - 1]!.bridge;
    const first = a.p(-a.left),
      second = a.p(a.right),
      third = b.p(b.right),
      fourth = b.p(-b.left);
    g.tile(sheet, first, second, third, fourth, [0, a.uv, 1, b.uv]);
    // Barycentrics follow the two triangles in the renderer's tile() call exactly.
    // Loose stones use the actual surface. All flat wear lives in the paint.
    const at: SurfacePoint = (t, x, lift = 0.018) => {
      const left = mix(a.left, b.left, t);
      const s = Math.max(0, Math.min(1, (x + left) / (left + mix(a.right, b.right, t))));
      const w = Math.min(t, s);
      const axis = (j: 0 | 1 | 2) =>
        first[j] * (1 - Math.max(t, s)) + second[j] * (s - w) + third[j] * w + fourth[j] * (t - w);
      return [axis(0), axis(1) + lift, axis(2)];
    };
    const age = mix(a.distress, b.distress, 0.5);
    const active = i > 3 && i < end - 3;
    for (const side of [-1, 1]) {
      const left = side < 0;
      const u = side * (left ? a.left : a.right),
        v = side * (left ? b.left : b.right);
      // The bridge has one fascia. Its vertices meet these same road corners.
      if (!bridge) {
        const x = side * a.flanks[left ? 0 : 1]!,
          y = side * b.flanks[left ? 0 : 1]!;
        const c = tone(shoulder, aggregate, r() * 0.59, 0.91 + r() * 0.14);
        const offset = left ? 0.038 : 0.96;
        const outerA = a.vergePoint(x, false),
          outerB = b.vergePoint(y, false);
        g.tile(verge, a.p(u), outerA, outerB, b.p(v), [offset, a.uv, offset - side * (loose ? 0.22 : 0.11), b.uv]);
        // Past the berm it is open ground, trodden at first. The wear is spent where it goes under the land, a little
        // before its foot, so there the two are one colour.
        const trodden = ([x, , z]: Point, wear: number): Soil => {
          const own = earth(x, z),
            lit = (k: 0 | 1 | 2) => Math.max(0, mix(own.light[k], ((c >> (16 - 8 * k)) & 255) / 255, wear));
          return { ...own, light: [lit(0), lit(1), lit(2)] };
        };
        const footA = a.vergePoint(x + side * (1.1 + a.distress * 0.5), true),
          footB = b.vergePoint(y + side * (1.1 + b.distress * 0.5), true);
        const [bermA, bermB, bareA, bareB] = [
          trodden(outerA, 0.38),
          trodden(outerB, 0.38),
          trodden(footA, -0.3),
          trodden(footB, -0.3),
        ];
        g.ground(outerA, footA, outerB, bermA, bareA, bermB);
        g.ground(footA, footB, outerB, bareA, bareB, bermB);
        // The chipped edge is in the paint itself. These loose pieces are the
        // only debris that stand above it. Avoid tiny coplanar decorative fans.
        if (active && r() < (broken ? 0.63 : loose ? 0.41 : 0.11)) {
          const t = 0.13 + 0.74 * r();
          chip(g, at, r, mix(u, v, t) - side * (0.23 + r() * 0.47), t, 0.09 + 0.14 * r(), c);
        }
      }
      if (active && !bridge && (loose || broken)) {
        const amount = Math.floor(r() * (1 + age * (gravel ? 8 : 4)));
        for (let j = 0; j < amount; j++) {
          const t = 0.1 + r() * 0.8;
          const x = mix(u, v, t) - side * (0.19 + r() ** 2 * (gravel ? 1.41 : 0.83));
          chip(g, at, r, x, t, 0.036 + 0.13 * r(), aggregate);
        }
      }
    }
  }
  roadside(g, line, seed + 72 * index, minor, pavingStyle, op?.height);
}

// The height function is affine inside a terrain triangle. Split each strip
// wherever x, z or x+z crosses the grid before sampling its elevation. On a
// ridgeline this keeps the trail in contact even at the outside of a turn.
function trailPanel(g: G, op: Operation, border: XZ[], height: number, color: number) {
  let pieces = [border];
  for (const axis of [(p: XZ) => p.x, (p: XZ) => p.z, (p: XZ) => p.x + p.z]) {
    const values = border.map(axis);
    const high = Math.max(...values);
    for (let cut = (Math.floor(Math.min(...values) / step) + 1) * step; cut < high; cut += step) {
      const next: XZ[][] = [];
      for (const piece of pieces) {
        const a: XZ[] = [],
          b: XZ[] = [];
        let last = piece.at(-1)!,
          prev = axis(last) - cut;
        for (const p of piece) {
          const delta = axis(p) - cut;
          if (delta * prev < 0) {
            const f = prev / (prev - delta);
            const hit = { x: mix(last.x, p.x, f), z: mix(last.z, p.z, f) };
            a.push(hit);
            b.push(hit);
          }
          if (delta <= 0) a.push(p);
          if (delta >= 0) b.push(p);
          last = p;
          prev = delta;
        }
        if (a.length > 2) next.push(a);
        if (b.length > 2) next.push(b);
      }
      pieces = next;
    }
  }
  for (const piece of pieces) {
    const points = piece.map(({ x, z }): Point => [x, op.height(x, z) + height, z]);
    const a = points[0]!;
    for (let i = 2; i < points.length; i++) {
      const b = points[i - 1]!,
        c = points[i]!;
      if (Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) > 1e-7) g.tri(a, b, c, color);
    }
  }
}
export function trailMarkers(g: G, op: Operation, soil: Soiled = () => op.province.land[0]) {
  const used = new Set<string>();
  for (const [k, trail] of op.trails.entries()) {
    // Feet only wear the ground a little paler than it lies.
    const pale = op.province.terrain === 'frost' ? 0x98a3a6 : 0x8f775b;
    const path = footpath(trail);
    const edges = path.map((v, j) => {
      const prev = path[j - 1] ?? v,
        next = path[j + 1] ?? v;
      const dx = next.x - prev.x,
        dz = next.z - prev.z;
      const length = Math.max(0.001, Math.hypot(dx, dz));
      const q = op.land.n(v.x, v.z, 16, 156);
      const edge = (side: number, w = 0.47 + 0.32 * q): XZ => ({
        x: v.x + (side * dz * w) / length,
        z: v.z - (side * dx * w) / length,
      });
      return { a: edge(-1), b: edge(1), color: tone(soil(v.x, v.z), pale, 0.3 + 0.2 * q), edge };
    });
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]!,
        b = trail[i]!;
      if (
        Math.hypot(b.x - a.x, b.z - a.z) < 0.1 ||
        op.roadDistance(a.x, a.z) < 8 ||
        op.roadDistance(b.x, b.z) < 8 ||
        op.sites.some((s) => Math.hypot(s.x - a.x, s.z - a.z) < 27)
      )
        continue;
      // Two route plans can briefly use the same pass in opposite directions.
      const u = a.x + ',' + a.z,
        v = b.x + ',' + b.z,
        key = u < v ? u + '/' + v : v + '/' + u;
      if (used.has(key)) continue;
      used.add(key);
      const l = edges[i - 1]!,
        r = edges[i]!;
      trailPanel(g, op, [l.a, r.a, r.b, l.b], 0.028 + 0.004 * k, l.color);
      if (i % 9 !== 2) continue;
      const { x, z } = l.edge(1, 1.34),
        y = op.height(x, z);
      if (y < 0) continue;
      g.box(x, y + 0.56, z, 0.12, 1.4, 0.12, 0x463b31);
      g.box(x, y + 1.21, z, 0.18, 0.19, 0.18, 0xffb549);
      g.box(x, y + 1.08, z, 0.17, 0.09, 0.17, 0x252936);
    }
  }
}
