import { dirtLane, dirtVerge } from '../render/dirtLight.ts';
import { surfacePass } from '../render/roadFilm.ts';
import { isHighway, roadWidth } from './highways.ts';
import { paveJoin, roadEnds, vergeAt } from './junctions.ts';
import { crossSection, roadBed } from './roadBed.ts';
import { roadside } from './roadside.ts';
import { gridOf, random, noise, step } from './land.ts';
import { mix, sm, species } from '../field/kit.ts';
import { plant } from '../field/understory.ts';
import type { FieldG, G, Point, Soil } from '../render/g.ts';
import type { Operation, Road } from './layout.ts';
import type { Region } from './regions.ts';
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

// Reflect the body of a texture at real stations. The two aprons blend out
// markings before an intersection or a change between asphalt and bridge deck.
function textureAt(i: number, limit: number) {
  // On a short approach reflect only the first few metres. Squeezing all
  // 128 metres into a gate or abutment would turn the divider into a ladder.
  if (limit <= 1) return i / 64;
  if (limit < 20) {
    const turn = Math.floor(limit / 2);
    return ((i <= turn ? i / turn : (limit - i) / (limit - turn)) * limit) / 64;
  }
  const head = 3;
  if (i <= head) return (i / head) * 0.09375;
  if (i >= limit - head) return 1 - ((limit - i) / head) * 0.09375;
  const body = limit - 2 * head,
    repeats = 1 + 2 * Math.floor(body / 52);
  const row = i - head;
  const k = Math.min(repeats - 1, Math.floor(((row + 0.499999) / body) * repeats));
  const from = Math.round((k * body) / repeats),
    to = Math.round(((k + 1) * body) / repeats);
  const fraction = (row - from) / (to - from);
  return 0.09375 + 0.8125 * (k % 2 ? 1 - fraction : fraction);
}

// The roots on a shoulder follow the same torn edge as the paving.
export function pavingProfile(road: Road, seed: number, index: number, op?: Operation) {
  const { minor } = road,
    line = op ? roadBed(op, road) : road.line;
  const world = op?.province ?? provinces[0];
  const highway = op && isHighway(op, road);
  const pavingStyle: RoadStyle = highway
    ? 'Highway'
    : op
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
  const edge = op ? roadWidth(op, road) : minor ? 3.5 : 5;
  const aggregate = tone(world.land[4], 0x908374, 0.53);
  const shoulder = tone(world.land[0], 0x705645, 0.57);
  const wet = world.climate === 'rain';
  const { start, last, head, tail, gateStart, gateEnd, joins } = roadEnds(op, road);
  const end = last + 1;
  // The bridge fascia runs from the station before the first deck flag to
  // the station after its last. Take five stations to taper down to that width.
  const deckStart = line.findIndex((v) => v.bridge) - 1;
  const deckEnd = line.findLastIndex((v) => v.bridge) + 1;
  const crossing = deckEnd > 0;
  function paint(i: number) {
    let from = start,
      to = last,
      deck = false;
    if (highway && crossing) {
      if (i <= deckStart) to = deckStart;
      else if (i > deckEnd) from = deckEnd;
      else {
        from = deckStart;
        to = deckEnd;
        deck = true;
      }
    }
    return { deck, top: textureAt(i - 1 - from, to - from), bottom: textureAt(i - from, to - from) };
  }
  const samples = line.map((v, i) => {
    const a = line[i - 1] ?? v,
      b = line[i + 1] ?? v;
    const deck = v.bridge || !!a.bridge || !!b.bridge;
    const mouth = i === start ? head : i === last ? tail : undefined;
    const gate = i === start ? gateStart : i === last ? gateEnd : undefined;
    const wear = deck ? 0 : sm(Math.min(i - start, last - i) / 6);
    // A bridge can start just four stations past a tight junction. Finish the
    // taper in that space, keeping the complete width at the mouth of the fork.
    const taper = (d: number, run: number) => sm(d / Math.max(1, Math.min(5, run)));
    const span = crossing ? Math.max(taper(deckStart - i, deckStart - start), taper(i - deckEnd, last - deckEnd)) : 1;
    const opening = Math.min(span, gateStart ? sm((i - start) / 5) : 1, gateEnd ? sm((last - i) / 5) : 1);
    const width = highway ? mix(5, edge, opening) : edge;
    const distress = sm((n(i, 3, 9, 1) - 0.12) * 1.26);
    const cut = (side: number) => {
      const tooth = 0.45 * distress + 0.28 * n(i, side, 3, 3) + 0.27 * r();
      const loss = mud
        ? 0.2 + 0.21 * tooth
        : gravel
          ? 0.046 + 0.23 * tooth
          : broken
            ? 0.034 + 0.31 * tooth ** 2
            : highway
              ? 0.005 + 0.024 * tooth
              : 0.015 + 0.064 * tooth;
      return width * (1 - loss * wear * (highway ? opening : 1));
    };
    const left = cut(-1),
      right = cut(1);
    const p = mouth?.point ?? gate ?? crossSection(v, b.x - a.x, b.z - a.z);
    const apron = (lane: number) =>
      lane +
      (mouth || loose ? 0.32 : 0.18) +
      (0.24 + r() ** 2 * (mud ? 1.94 : gravel ? 1.65 : broken ? 1.45 : 0.72)) * wear;
    const flanks = [apron(left), apron(right)];
    // The rough outside skirt ends just below the actual graded ground. A
    // shallow berm follows it down, including where the alignment meets a pad.
    const vergePoint = (u: number, outer: boolean) => vergeAt(p(u), outer, op?.height);
    const toe = 1.1 + distress * 0.5 * wear;
    return { p, left, right, distress, flanks, deck, vergePoint, toe };
  });
  return {
    samples,
    start,
    end,
    world,
    pavingStyle,
    paint,
    joins,
    loose,
    mud,
    broken,
    gravel,
    shoulder,
    aggregate,
    wet,
    r,
    wild,
    edge,
  };
}

/** Index rooted plants by terrain tile. Paving stays cached when a blast takes the verge out,
 * and rebuilding a cell need only visit its own shoulders. */
export function verges(op: Operation, paint: Planting) {
  type Stem = { slot: number; x: number; y: number; z: number; h: number; tint: number; dx: number; dz: number };
  const stands = new Map<number, Stem[]>();
  const { extent, count } = gridOf(op);
  op.roads.forEach((road, index) => {
    if (road.street || road.line.length < 2) return;
    const { samples, start, end, world, loose, broken, shoulder, wet, wild, edge } = pavingProfile(
      road,
      op.seed,
      index,
      op,
    );
    for (let i = start + 4; i < end - 3; i++) {
      const a = samples[i - 1]!,
        b = samples[i]!;
      const age = mix(a.distress, b.distress, 0.5);
      for (const side of [-1, 1]) {
        // Flora grows from the same graded earth as the adjacent biome. Keep it away
        // from the intersection itself, but let sedge spread onto a neglected verge.
        if (
          !a.deck &&
          !b.deck &&
          wild() <
            (wet ? 0.75 : world.terrain === 'frost' ? 0.14 : 0.36) *
              (loose || broken ? 1 : surfacePass && wet ? 0.98 : 0.47)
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
            const h = sp.meters * (0.61 + 0.97 * wild()) * (surfacePass && wet ? 1.15 : 1);
            if (ground <= 0 || Math.max(Math.abs(px), Math.abs(pz)) >= extent) continue;
            const gap = op.roadDistance(px, pz);
            if (gap <= edge || (surfacePass && wet && gap < 6)) continue;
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
  op?: Operation & Partial<Pick<Region, 'tunnel' | 'landmarks'>>,
  painting = roadPainting,
  earth: (x: number, z: number) => Soil = () => ({ light: [0.4, 0.4, 0.4], slope: 0, sun: 1 }),
  remember?: (a: Point, b: Point, c: Point, d: Point) => void,
) {
  const { line, minor } = road;
  if (line.length < 2) return;
  const { samples, start, end, world, pavingStyle, paint, joins, loose, broken, gravel, shoulder, aggregate, r, edge } =
    pavingProfile(road, seed, index, op);
  const sheet = painting(world, pavingStyle);
  const verge = loose ? sheet : painting(world, 'Gravel');
  const tile: G['tile'] = (image, a, b, c, d, uv) => {
    remember?.(a, b, c, d);
    g.tile(image, a, b, c, d, uv);
  };
  if (op) for (const join of joins) paveJoin(g, join, sheet, verge, op.height, earth, tile);
  let deckSheet: typeof sheet | undefined;
  for (let i = start + 1; i < end; i++) {
    const a = samples[i - 1]!,
      b = samples[i]!,
      bridge = line[i]!.bridge || line[i - 1]!.bridge;
    const first = a.p(-a.left),
      second = a.p(a.right),
      third = b.p(b.right),
      fourth = b.p(-b.left);
    const { deck, top, bottom } = paint(i);
    if (deck) deckSheet ??= painting(world, 'Causeway');
    tile(deck ? deckSheet! : sheet, first, second, third, fourth, [0, top, 1, bottom]);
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
    const active = i > start + 3 && i < end - 3;
    for (const side of [-1, 1]) {
      const left = side < 0;
      const u = side * (left ? a.left : a.right),
        v = side * (left ? b.left : b.right);
      // The bridge has one fascia. Its vertices meet these same road corners.
      if (!bridge) {
        const x = side * a.flanks[left ? 0 : 1]!,
          y = side * b.flanks[left ? 0 : 1]!;
        const c = tone(shoulder, aggregate, r() * 0.59, 0.91 + r() * 0.14);
        const outerA = a.vergePoint(x, false),
          outerB = b.vergePoint(y, false);
        // Dirt breaks up over the land past the edge of the carriageway. Paving has a strip of the gravel itself.
        const from = loose ? Number(!left) : left ? 0.038 : 0.96,
          to = loose ? from + (side * dirtVerge) / dirtLane : from - side * 0.11;
        tile(verge, a.p(u), outerA, outerB, b.p(v), [from, top, to, bottom]);
        // Past the berm it is open ground, trodden at first. The wear is spent where it goes under the land, a little
        // before its foot, so there the two are one colour.
        const trodden = ([x, , z]: Point, wear: number): Soil => {
          const own = earth(x, z),
            lit = (k: 0 | 1 | 2) => Math.max(0, mix(own.light[k], ((c >> (16 - 8 * k)) & 255) / 255, wear));
          return { ...own, light: [lit(0), lit(1), lit(2)] };
        };
        const footA = a.vergePoint(x + side * a.toe, true),
          footB = b.vergePoint(y + side * b.toe, true);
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
        if (active && r() < (broken ? 0.63 : loose ? 0.41 : surfacePass && world.climate === 'rain' ? 0.39 : 0.11)) {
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
  // A survey's tunnel and entrances refer to the stations themselves. Keep
  // wayfinding, guardrails and both ends of utility lines clear of them.
  const clear = new Set(op?.tunnel);
  for (const h of op?.landmarks ?? []) clear.add(h.access);
  const excluded = new Uint8Array(line.length);
  line.forEach((p, i) => {
    if (p.roof !== undefined || clear.has(p)) excluded.fill(1, Math.max(0, i - 3), i + 4);
  });
  roadside(g, op ? roadBed(op, road) : line, seed + 72 * index, minor, pavingStyle, op?.height, edge, excluded);
}

/** The posts along the footpaths. Feet have worn the ground itself (`ecology.ts`), so nothing is laid over it. */
export function trailMarkers(g: Pick<G, 'box'>, op: Operation) {
  const used = new Set<string>();
  for (const trail of op.trails) {
    const path = footpath(trail);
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
      if (i % 9 !== 2) continue;
      const at = path[i - 1]!,
        [dx, dz] = [path[i]!.x - path[i - 2]!.x, path[i]!.z - path[i - 2]!.z],
        out = 1.34 / Math.max(0.001, Math.hypot(dx, dz)),
        [x, z] = [at.x + dz * out, at.z - dx * out],
        y = op.height(x, z);
      if (y < 0) continue;
      g.box(x, y + 0.56, z, 0.12, 1.4, 0.12, 0x463b31);
      g.box(x, y + 1.21, z, 0.18, 0.19, 0.18, 0xffb549);
      g.box(x, y + 1.08, z, 0.17, 0.09, 0.17, 0x252936);
    }
  }
}
