import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import { FLOATS } from '../render/geometry.ts';
import { withFieldSeed } from '../field/kit.ts';
import { planCity } from './cityPlan.ts';
import { cutting, viaduct } from './cityRails.ts';
import { checkpoint, vehicle } from './cityStreets.ts';
import { colony, type Colony } from './colony.ts';
import { cityLot, sight, townLot } from './drawnForTests.ts';
import { drawCoverPanel } from './impactArt.ts';
import { drawWork } from './outpostArt.ts';
import { outposts, parts } from './outpostsForTests.ts';
import { gatehouse } from './gatehouse.ts';
import { capture } from './meshForTests.ts';
import { checkpoint as post } from './relief.ts';
import { orange, siteKit } from './siteKit.ts';
import { spike } from '../wreck/crystal.ts';
import { seed } from '../wreck/kit.ts';
import { planExpedition } from './expeditionPlan.ts';
import { stores } from './shiftStores.ts';
import { pier } from './shiftPiers.ts';
import { upperWorks, freightCar } from './shiftWalkways.ts';
import type { Lot, LotKind } from './townPlan.ts';

const minus = (p: Point, q: Point): Point => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot = (p: Point, q: Point) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: Point, q: Point): Point => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];

/** What of the triangle `a` lies within `b`, both in one plane of the way `n`. */
function shared(a: readonly Point[], b: readonly Point[], n: Point): readonly Point[] {
  const turn = Math.sign(dot(cross(minus(b[1]!, b[0]!), minus(b[2]!, b[0]!)), n));
  return b.reduce<readonly Point[]>((left, p, i) => {
    const inward = cross(n, minus(b[(i + 1) % 3]!, p)),
      depth = (q: Point) => turn * dot(inward, minus(q, p));
    return left.flatMap((q, j) => {
      const next = left[(j + 1) % left.length]!,
        [from, to] = [depth(q), depth(next)],
        t = from / (from - to),
        on: Point = [q[0] + (next[0] - q[0]) * t, q[1] + (next[1] - q[1]) * t, q[2] + (next[2] - q[2]) * t];
      return [...(from >= 0 ? [q] : []), ...(from >= 0 !== to >= 0 ? [on] : [])];
    });
  }, a);
}

type Face = { at: number; n: Point; out: number; light: number; corners: Point[] };
/** Every triangle a painter lays, by the way it lies. `out` tells on which side of it its own box or drum is not. */
function faces(paint: (g: G) => void): { planes: Map<string, Face[]>; mesh: number[] } {
  const planes = new Map<string, Face[]>(),
    mesh: number[] = [];
  const lay = (piece: number[], solid: boolean) => {
    const points = Array.from({ length: piece.length / FLOATS }, (_, i) => piece.slice(i * FLOATS, i * FLOATS + 3));
    const heart = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k]!, 0) / points.length) as unknown as Point;
    for (let i = 0; i < points.length; i += 3) {
      const corners = points.slice(i, i + 3) as unknown as Point[],
        way = cross(minus(corners[1]!, corners[0]!), minus(corners[2]!, corners[0]!)),
        long = Math.hypot(...way);
      if (long < 0.01) continue;
      const side = Math.sign(way.find((v) => Math.abs(v) > long / 1000)!) / long,
        n: Point = [way[0] * side, way[1] * side, way[2] * side],
        key = n.map((v) => Math.round(v * 500) + 0).join(),
        [red, green, blue] = piece.slice(i * FLOATS + 3) as [number, number, number];
      if (!planes.has(key)) planes.set(key, []);
      planes.get(key)!.push({
        at: dot(n, corners[0]!),
        n,
        out: solid ? Math.sign(dot(n, minus(corners[0]!, heart))) : 0,
        light: 0.3 * red + 0.59 * green + 0.11 * blue,
        corners,
      });
    }
    for (const v of piece) mesh.push(v);
  };
  paint({
    tile() {},
    box: (...at: Parameters<G['box']>) =>
      lay(
        capture((g) => g.box(...at)),
        true,
      ),
    rod: (...at: Parameters<G['rod']>) =>
      lay(
        capture((g) => g.rod(...at)),
        true,
      ),
    quad: (...at: Parameters<G['quad']>) =>
      lay(
        capture((g) => g.quad(...at)),
        false,
      ),
    tri: (...at: Parameters<G['tri']>) =>
      lay(
        capture((g) => g.tri(...at)),
        false,
      ),
  } as Partial<G> as G);
  return { planes, mesh };
}

/** The square metres where two faces of clearly different brightness lie within a third of a millimetre of one plane
 *  and one who stands off it, over ground at `floor`, sees them. From `close` by the least patch counts. */
function fighting(paint: (g: G) => void, floor = 0, close = false): number {
  const [speck, away] = close ? [0.001, 0.8] : [0.02, 2.5];
  const { planes, mesh } = faces(paint);
  let sum = 0;
  for (const all of planes.values()) {
    all.sort((a, b) => a.at - b.at);
    for (const [i, a] of all.entries())
      for (let j = i + 1; j < all.length && all[j]!.at - a.at < 0.0003; j++) {
        const b = all[j]!;
        // Two that touch back to back show from neither side.
        if (Math.abs(b.light - a.light) < 0.04 || a.out * b.out < 0) continue;
        const part = shared(a.corners, b.corners, a.n);
        if (part.length < 3) continue;
        const [first] = part,
          size = part
            .slice(2)
            .reduce((s, q, k) => s + dot(cross(minus(part[k + 1]!, first!), minus(q, first!)), a.n), 0);
        if (Math.abs(size) < 2 * speck) continue;
        const middle = [0, 1, 2].map((k) => part.reduce((s, q) => s + q[k]!, 0) / part.length) as unknown as Point,
          side = a.out || b.out;
        const seen = (side ? [side] : [-1, 1]).some((way) => {
          const eye = middle.map((v, k) => v + a.n[k]! * way * away + [0.31, 0.27, 0.23][k]!) as unknown as Point;
          return eye[1] > floor && Math.abs(sight(mesh, eye, middle).far - Math.hypot(...minus(middle, eye))) < 0.001;
        });
        if (seen) sum += Math.abs(size) / 2;
      }
  }
  return sum;
}

/** Left level, rounding picks one of the two at each small step of the eye, and the whole overlap flickers. A few
 *  small ones are let be. */
const least = 1;

test('no large faces of a city building lie level with each other, from its door or from over the street', () => {
  for (const seed of [7, 7242]) {
    const lots = planCity(seed).blocks.flatMap((block) => block.buildings);
    for (const form of new Set(lots.map((b) => b.form)))
      for (const b of lots.filter((lot) => lot.form === form).slice(0, 2))
        for (const level of [0, 1, 2] as const) {
          const inside = (['dressed', 'outlines', 'none'] as const)[level],
            area = fighting(cityLot(b, level, inside));
          assert.ok(area < least, `${form} ${b.id} at ${level}: ${area.toFixed(2)} square metres`);
        }
  }
});

test("nor do those of a town's home", () => {
  const kinds: LotKind[] = ['cottage', 'terrace', 'store', 'hall', 'workshop', 'tower'];
  for (const kind of kinds) {
    const lot: Lot = { x: 0, z: 0, spin: 0, seed: 11, kind, broken: false };
    const area = fighting(townLot(lot, false, 'dressed'));
    assert.ok(area < least, `${kind}: ${area.toFixed(2)} square metres`);
  }
});

test("nor do those of a city's two lines, down in the cutting and up on the piers", () => {
  const city = planCity(7242);
  for (const [paint, floor] of [
    [cutting, -city.cut.depth],
    [viaduct, 0],
  ] as const) {
    const area = fighting(
      (g) => withFieldSeed(7, () => paint(colony(siteKit(g, 0, 0, 0, 0, 4), 'crystal'), city, 0)),
      floor,
    );
    assert.ok(area < least, `${paint.name}: ${area.toFixed(2)} square metres`);
  }
});

/** What stands about in a yard or a street is small, and seen from close by. */
const alone = (draw: (c: Colony) => void) =>
  fighting((g) => withFieldSeed(7, () => draw(colony(siteKit(g, 0, 0, 0, 0, 4), 'crystal'))), 0, true);

test('nor does any of a freight case, by itself or two high, a road barrier, a cabin or a watch tower', () => {
  const props: [string, (c: Colony) => void][] = [
    ['case', (c) => c.crate(0, 0, c.paint)],
    ...[0.97, 0.99, 1, 1.04].map((up): [string, (c: Colony) => void] => [
      `case on another at ${up}`,
      (c) => [0, up].forEach((base) => c.crate(0, 0, base ? c.paint : c.accent, base)),
    ]),
    ['barrier', (c) => c.wall(0, 0)],
    ['cabin', (c) => c.cabin(0, 0, orange)],
    ['checkpoint', post],
  ];
  for (const [name, draw] of props) assert.ok(alone(draw) < 0.005, `${name}: ${alone(draw).toFixed(3)} square metres`);
});

test("nor does any of a parked vehicle, or of a gate's booths and their blocks", () => {
  for (const kind of ['car', 'van', 'truck', 'bus'] as const)
    for (const wreck of [false, true])
      for (const level of [0, 1, 2] as const)
        // Where it stands decides its trim.
        for (let x = 0; x < 24; x += 3) {
          const area = alone((c) => vehicle(c, { x, z: 0, yaw: 0, kind, wreck, paint: 0x7b8583 }, level));
          assert.ok(
            area < 0.005,
            `${wreck ? 'burnt ' : ''}${kind} at ${x}, ${level}: ${area.toFixed(3)} square metres`,
          );
        }
  const city = planCity(7);
  for (const [i, piece] of checkpoint(city).slice(0, 4).entries()) {
    const area = alone((c) => gatehouse(c, { ...piece, x: 0, z: 0, yaw: 0 }, city.seed, i));
    assert.ok(area < 0.005, `gate piece ${i}: ${area.toFixed(3)} square metres`);
  }
});

test('Conquest cover caps, bunker posts and hangar rims own their visible surfaces', () => {
  const row = parts.filter((part) => part.kind === 'rail').slice(0, 4);
  assert.equal(row.length, 4);
  for (const hp of [4, 1]) {
    const area = fighting(
      (g) => {
        for (const [i, { x, y, z, yaw, h, paint }] of row.entries())
          drawCoverPanel(g, x, y - h / 2, z, yaw, h, hp, h / 2, i, paint);
      },
      0,
      true,
    );
    assert.equal(area, 0, 'barricade at ' + hp + ' HP');
  }
  for (const kind of ['hangar', 'bunker', 'cabin', 'relay', 'freight'])
    assert.ok(
      outposts.some((work) => work.kind === kind),
      kind,
    );
  for (const work of outposts)
    for (const stage of [0, 1, 2] as const)
      for (const far of [false, true]) {
        const area = fighting((g) => drawWork(g, work, stage, far), work.y, true);
        assert.equal(area, 0, [work.id, stage, far].join('/'));
        if (work.kind === 'freight' && !stage && !far)
          assert.equal(
            fighting((g) => drawWork(g, work, stage, far, undefined, true), work.y, true),
            0,
            'burnt carrier',
          );
      }
});

test('crystal highlights share edges with the facets around them', () => {
  for (const id of [1, 2, 3, 8]) {
    assert.equal(
      fighting((g) => spike(g, 0, 0, 0, 3, 1, 0.5, -0.3, seed(id)), 0, true),
      0,
    );
  }
});

test('Expedition fittings, walkways and moving platforms have a single exposed finish', (t) => {
  const saved = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = saved;
  });
  globalThis.OffscreenCanvas = class {
    readonly getContext = () => ({
      fillRect() {},
      drawImage() {},
      createRadialGradient: () => ({ addColorStop() {} }),
    });
  } as unknown as typeof OffscreenCanvas;
  const plan = planExpedition(1, 1);
  for (const kind of ['rack', 'pillar', 'tank', 'bank', 'crate', 'pipe'] as const) {
    const owner = plan.rooms.find((r) => r.cover.some((c) => c.kind === kind && !c.pier))!;
    const fitting = owner.cover.find((c) => c.kind === kind && !c.pier)!;
    const area = fighting((g) => stores(g, fitting, owner, plan.site, 42), 0, true);
    assert.equal(area, 0, kind);
  }
  const court = plan.rooms.find((r) => r.form === 'court')!;
  assert.equal(
    fighting((g) => upperWorks(g, court, plan), 0, true),
    0,
    'upper walkways',
  );
  for (const y of [0.12, 3.2, 7.6])
    assert.equal(
      fighting((g) => freightCar(g, court, plan, y), 0, true),
      0,
      'lift at ' + y,
    );
  const room = plan.rooms.find((r) => r.cover.some((c) => c.pier && c.h < r.h))!;
  const low = room.cover.find((c) => c.pier && c.h < room.h)!;
  assert.equal(
    fighting((g) => pier(g, low, room, plan, 0), 0, true),
    0,
    'low pier',
  );
  const cave = planExpedition(2, 1);
  const sump = cave.rooms.find((r) => r.role === 'sump' && r.cover.some((c) => c.pier && c.h < r.h))!;
  const supports = sump.cover.filter((c) => c.pier && c.h < sump.h);
  assert.ok(supports.length > 0);
  for (const column of supports) {
    assert.equal(
      fighting((g) => pier(g, column, sump, cave, sump.cover.indexOf(column)), 0, true),
      0,
      'rock under the metal cap at ' + column.h,
    );
  }
});
