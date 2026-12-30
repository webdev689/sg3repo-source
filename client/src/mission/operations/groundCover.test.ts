import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flora, species, withFieldSeed } from '../field/kit.ts';
import { FINISH } from '../render/geometry.ts';
import { understory } from '../field/understory.ts';
import { sunkAt } from '../render/foliage.ts';
import type { FieldG, G, Picture, Point } from '../render/g.ts';
import { depthOf } from '../scene/fragments.ts';
import { clearances, disturbed, type Cleared } from './clearance.ts';
import { planter } from './cityLandmarks.ts';
import { planCity } from './cityPlan.ts';
import { roomForBed } from './cityStreets.ts';
import { colony } from './colony.ts';
import { siteKit } from './siteKit.ts';
import { verges } from './lanes.ts';
import { groundTile, paintField } from './ecology.ts';
import { barricade, FieldWear, type Cut } from './fieldDamage.ts';
import { groundCover, scatter } from './groundCover.ts';
import { gridOf, step, type XZ } from './land.ts';
import { outcrops } from './outcrops.ts';
import { provinces } from './provinces.ts';
import { generateRegion, type Region } from './regions.ts';
import { operationScene } from './scene.ts';

const region = generateRegion(provinces[0], 7314),
  paint = paintField(region),
  atlas = {} as Picture;

function supplied(draw: () => void) {
  const old = understory.splice(0, understory.length, atlas);
  try {
    draw();
  } finally {
    understory.splice(0, understory.length, ...old);
  }
}

test('all 31 worlds draw their own ground cover and native stones on level, unworn soil', () => {
  supplied(() => {
    const seen = new Set<number>(),
      worlds = new Set<string>();
    const open = { ...paint, wear: new Uint8Array(paint.wear.length), mask: new Uint8Array(paint.mask.length) };
    for (const province of provinces) {
      const op = { ...region, province, height: () => 12, roadDistance: () => 20, sites: [] };
      let signature = 0;
      let blades = 0,
        chips = 0;
      const families = { spore: 0, ocean: 0, frost: 3, cinder: 1, desert: 1, storm: 3, crystal: 2 };
      scatter(
        {
          sprite(img, x, y, z, w, h, _deck, plant) {
            assert.equal(img, atlas);
            assert.ok(typeof plant === 'object' && plant.cell !== undefined);
            assert.equal(Math.floor((plant.cell % 16) / 4), families[province.terrain]);
            seen.add(plant.cell);
            assert.ok(w > 0 && h > 0 && h < 0.65);
            assert.ok(y < 12 && y + h > 12);
            assert.ok(x >= 0 && x < 64 && z >= 0 && z < 64);
            signature += h;
            blades++;
          },
          tri(a, b, c) {
            assert.ok(a[1] < 12 && b[1] < 12 && c[1] > 12 && c[1] < 12.2);
            chips++;
          },
        },
        op,
        open,
        16,
        16,
      );
      worlds.add([blades, chips, signature].join());
      assert.ok(blades > 30 && chips > 30, province.id);
      assert.ok(2 * blades + chips < 5000, province.id);
    }
    assert.equal(seen.size, 32);
    assert.equal(worlds.size, provinces.length);
  });
});

test('slopes, water, beds, trails and blasts remove individual roots without reseeding their neighbours', () => {
  supplied(() => {
    const { count, extent } = gridOf(region);
    function read(cuts?: readonly Cut[]) {
      const roots: Parameters<G['sprite']>[] = [];
      const mesh: Pick<G, 'sprite' | 'tri'> = {
        sprite(...args) {
          roots.push(args);
        },
        tri() {},
      };
      for (let j = 12; j < 15; j++) for (let i = 10; i < 13; i++) scatter(mesh, region, paint, i, j, cuts);
      return roots;
    }
    const roots = read();
    assert.ok(roots.length > 1000);
    const ids = new Set<string>();
    for (const [, x, y, z, , h] of roots) {
      const key = x + '/' + z;
      assert.ok(!ids.has(key));
      ids.add(key);
      const k = Math.round((x + extent) / step) + count * Math.round((z + extent) / step);
      assert.equal(paint.wear[k], 0);
      assert.ok(paint.mask[k] !== 4 && paint.mask[k] !== 6);
      assert.ok(region.roadDistance(x, z) >= 7.7);
      const base = region.height(x, z);
      assert.ok(base >= 0.12 && y < base && y + h > base);
    }
    const [, x, , z] = roots[Math.floor(roots.length / 2)]!;
    const cuts = [{ x, z, depth: 0.72, radius: 5, lip: 0.12, tx: x + 6, tz: z + 4 }];
    const remaining = read(cuts);
    assert.ok(remaining.length < roots.length);
    for (const [, u, , v] of remaining) assert.equal(depthOf(cuts, u, v), 0);
    // Only the very last triangle beyond the mathematical lip may lose an extra root.
    const margin = [{ ...cuts[0]!, radius: 5.45 }];
    const beyond = ([, u, , v]: Parameters<G['sprite']>) => depthOf(margin, u, v) === 0;
    assert.deepEqual(remaining.filter(beyond), roots.filter(beyond));
    assert.deepEqual(read(), roots);
    const blank = () => assert.fail('a plant or stone in an excluded area');
    // No corner of the square is 30 m from the nearest of these four.
    const sites = region.sites
      .slice(0, 4)
      .map((site, k) => ({ ...site, x: (k & 1) * 32 - 304, z: (k >> 1) * 32 - 176 }));
    for (const test of [
      { height: () => -0.1 },
      { roadDistance: () => 7.5 },
      { height: (x: number) => x + 400 },
      { sites },
    ])
      scatter({ sprite: blank, tri: blank }, { ...region, ...test }, paint, 11, 13);
    for (const block of [
      { wear: paint.wear.slice().fill(1) },
      { mask: paint.mask.slice().fill(4) },
      { mask: paint.mask.slice().fill(6) },
    ])
      scatter({ sprite: blank, tri: blank }, region, { ...paint, ...block }, 11, 13);
  });
});

test('the live scene uses bounded, view-only batches, clears a round landing and invalidates adjoining roots', () => {
  supplied(() => {
    const landing = { x: -303.66, z: -150.2 };
    const damage = new FieldWear(region, barricade('rail', landing.x, region.height, landing.z - 8, 0)),
      drawn = operationScene(region, paint, damage, [landing]);
    const old = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture));
    const touched = new Set<string>();
    function draw(x: number, z: number) {
      const frame = new Map<string, string>();
      const batches = new Set<string>();
      let blades = 0,
        plants = 0;
      const g: Pick<FieldG, 'begin' | 'end' | 'cam' | 'cache' | 'sprite' | 'tri' | 'quad' | 'ground' | 'rod'> = {
        cam: { x, z, y: region.height(x, z) + 1.6, yaw: 0, pitch: -0.23 },
        begin(c) {
          this.cam = c;
        },
        end() {},
        tri() {},
        quad() {},
        ground() {},
        rod() {},
        cache(key, build, revision, usage) {
          assert.ok(!batches.has(key), 'two batches using ' + key);
          batches.add(key);
          if (key.startsWith('ops-understory/')) {
            assert.equal(usage, 'visible');
            frame.set(key, revision!);
            touched.add(key);
            if (x === landing.x) build();
          } else if (x === landing.x && key === 'ops-cell101') build();
        },
        sprite(img, u, _y, v) {
          assert.ok(Math.hypot(u - landing.x, v - landing.z) > 12);
          if (img === atlas) blades++;
          else plants++;
        },
      };
      drawn(g as FieldG, g.cam, 0, 0);
      if (x === landing.x) assert.ok(blades > 0 && plants > 0 && batches.has('ops-cover0'));
      assert.ok(frame.size > 0 && frame.size <= 16);
      return frame;
    }
    try {
      const first = draw(landing.x, landing.z);
      for (let x = -840; x < 840; x += 37) draw(x, x * 0.3);
      assert.ok(touched.size <= 16);
      assert.deepEqual(draw(landing.x, landing.z), first);
      damage.take({ parts: [], craters: [{ x: -250, z: -150, radius: 3, depth: 1 }] }, 0);
      assert.ok(damage.tileKey(101) && damage.tileKey(102));
      const after = draw(landing.x, landing.z);
      assert.equal([...after].filter(([k, v]) => v !== first.get(k)).length, 1);
      damage.reset();
      assert.deepEqual(draw(landing.x, landing.z), first);
    } finally {
      flora.splice(0, flora.length, ...old);
    }
  });
});

test('a square of the scene has all its trees, outcrops and roadside growth but what a landing or a crater takes', () => {
  const old = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture));
  try {
    const id = 101,
      [left, top] = [5 * 128 - region.radius, 6 * 128 - region.radius];
    const into = (roots: XZ[]): Pick<FieldG, 'sprite' | 'ground' | 'quad' | 'tri' | 'rod'> => ({
      ...{ ground() {}, quad() {}, tri() {}, rod() {} },
      sprite: (_image, x, _y, z) => void roots.push({ x, z }),
    });
    const kinds = [
      (g: FieldG) => groundTile(g, region, paint, 5 * 32, 6 * 32, 32),
      (g: FieldG) => outcrops(g, region, paint.wear, left, top, 128, id),
      (g: FieldG) => verges(region, paint)(g, id),
    ].map((draw) => {
      const roots: XZ[] = [];
      draw(into(roots) as FieldG);
      return roots;
    });
    const landings = kinds.map((roots) => roots.at(-1)!),
      craters = kinds.map((roots) => ({ ...roots[0]!, radius: 1.4, depth: 0.4 })),
      { cleared } = clearances(region.trails, landings),
      wear = new FieldWear(region, []);
    wear.take({ parts: [], craters }, 0);
    const scene = operationScene(region, paint, wear, landings);
    const expected = kinds.map((roots) => roots.filter(({ x, z }) => !cleared(x, z) && !disturbed(craters, x, z)));
    for (const [i, roots] of expected.entries()) assert.ok(roots.length && roots.length < kinds[i]!.length);
    for (const steady of [false, true]) {
      const drawn: XZ[] = [];
      const g: Partial<FieldG> = {
        ...into(drawn),
        cam: { x: left + 64, z: top + 64, y: 30, yaw: 0, pitch: 0 },
        begin(cam) {
          this.cam = cam;
        },
        end() {},
        cache(key, build) {
          if (key === 'ops-cell' + id) build();
        },
      };
      scene(g as FieldG, g.cam!, 0, 0, undefined, false, 0, steady);
      assert.deepEqual(drawn, expected.flat());
      assert.equal(g.cam!.steadyLeaves, steady, 'reduced motion holds the leaves still');
    }
  } finally {
    flora.splice(0, flora.length, ...old);
  }
});

test('ground is made again for a landing that its own plants reach, and all of it for another region', () => {
  const keys = (op: Region, landings: readonly XZ[] = []) => {
    const made = new Map<string, string>(),
      eye = { x: -256, z: -192, y: 30, yaw: 0, pitch: 0 };
    const g: Partial<FieldG> = {
      ...{ cam: eye, begin() {}, end() {}, sprite() {}, tri() {} },
      cache: (key, _build, revision = '') => void made.set(key, revision),
    };
    operationScene(op, paint, undefined, landings)(g as FieldG, eye, 0, 0);
    return made;
  };
  // Seedlings root 10 m outside a wet square. A leaning crystal can reach 16 m past a dry square's border.
  for (const [province, stray] of [
    [provinces[0], 10],
    [provinces[5], 16],
  ] as const) {
    const op = { ...region, province },
      before = keys(op),
      after = keys(op, [{ x: -256 - 12 - stray, z: -192 }]),
      elsewhere = keys({ ...op, seed: op.seed + 1 });
    const squares = [...before.keys()].filter((key) => /^ops-(cell|understory)/.test(key));
    const [east, beyond] = ['ops-cell102', 'ops-cell103'];
    assert.notEqual(after.get(east), before.get(east), province.id);
    assert.equal(after.get(beyond), before.get(beyond), province.id);
    const fine = squares.filter((key) => key.startsWith('ops-understory'));
    assert.ok(fine.some((key) => after.get(key) !== before.get(key)));
    for (const key of squares) assert.notEqual(elsewhere.get(key), before.get(key), key);
  }
});

test('a square of undergrowth is drawn from as far off as its last stones show', () => {
  const squares = (away: number) => {
    const drawn: string[] = [];
    const g: Pick<G, 'cache' | 'sprite' | 'tri'> = {
      cache: (key) => void drawn.push(key),
      ...{ sprite() {}, tri() {} },
    };
    const eye = { x: 5 * 128 - region.radius - away, z: 6 * 128 - region.radius + 32, y: 2, yaw: 0, pitch: 0 };
    groundCover(g, region, paint, eye, 5, 6, '');
    return drawn.length;
  };
  assert.equal(squares(sunkAt), 1);
  assert.equal(squares(128), 0);
});

test('clear the actual paths, caches, vehicle lanes, carry destination and hold spawns in world metres', () => {
  const at = (x: number, z = 0) => ({ x, z }),
    spot = (x: number) => ({ ...at(x), name: 'site' });
  const trail = [at(0, 8), at(4, 8), at(8, 8), at(8, 4), at(8, 0)];
  const { cleared } = clearances([trail], [at(-40)], {
    plan: {
      jobs: [{ ...spot(40), task: 'carry', to: spot(80) }],
      camps: [{ ...at(120), size: 'heavy', nests: [at(130)] }],
      finds: [{ ...at(145), kind: 'alloy', count: 2 }],
      caches: [at(160)],
      exit: spot(200),
    },
  });
  assert.ok(cleared(-52, 0) && !cleared(-52.01, 0));
  assert.ok(cleared(5.6, 5.6) && !cleared(8, 8));
  for (const x of [40, 80, 120, 130, 145, 160, 200]) assert.ok(cleared(x, 0));
  const conquest = {
    lane: [at(-41), at(0), at(0), at(0, 59)],
    posts: [{ ...spot(98), holder: null }],
    landings: [at(137)],
    exit: at(210),
    finds: [],
  };
  const lane = clearances([], [], { conquest });
  assert.ok(lane.cleared(-24, 3.5) && !lane.cleared(-24, 3.51));
  assert.ok(lane.cleared(3.5, 17) && !lane.cleared(3.51, 17));
  assert.ok(lane.cleared(98, 2) && lane.cleared(137, 3));
  assert.ok(lane.cleared(110, 0) && !lane.cleared(110.01, 0), 'the entire capture circle');
  // Both ends outside the circle. Only the middle of the stem projects into the post.
  assert.ok(lane.cleared(83, 12.5, { x: 113, z: 12.5, radius: 0.5 }));
  assert.ok(!lane.cleared(83, 12.51, { x: 113, z: 12.51, radius: 0.5 }));
  assert.ok(lane.cleared(-18, 32, { x: 18, z: 32, radius: 0.5 }), 'crosses a lane between bins');
  assert.ok(cleared(80, 12, { x: 80, z: 4.5, radius: 0.6 }), 'overhang at the delivery end');
  const noLane = clearances([], [], { conquest: { ...conquest, lane: [] } });
  assert.notEqual(lane.key, noLane.key);
  assert.notEqual(lane.keyAt(-128, 0, 128), noLane.keyAt(-128, 0, 128));
  assert.equal(lane.keyAt(128, 0, 128), noLane.keyAt(128, 0, 128));
  const hold = clearances([], [], {
    hold: {
      landing: { ...at(75), turn: 0 },
      core: at(42),
      gates: [{ ...at(103), turn: 0, inner: false }],
      exit: at(230),
      finds: [],
    },
  });
  assert.ok(hold.cleared(87, 0) && hold.cleared(42, 0) && hold.cleared(103, 2));
  assert.ok(hold.cleared(42, -8, { x: 42, z: -8, radius: 3 }), 'a broad vertical shaft beside the core');
});

test('field spikes leaning across a clearing disappear whole at both levels of detail, without rerolling others', () => {
  const op = { ...region, province: provinces[5], height: () => 8, roadDistance: () => 40 };
  const soil = { ...paint, wear: new Uint8Array(paint.wear.length), mask: new Uint8Array(paint.mask.length).fill(5) };
  const spikes = (cleared: Cleared = () => false, far = false) => {
    const tips: Point[] = [];
    const g: Partial<FieldG> = {
      ground() {},
      sprite() {},
      quad() {},
      rod() {},
      tri(a, b, p, col) {
        if (typeof col === 'number' && col >>> 24 === FINISH.crystal && p[1] > a[1] && p[1] > b[1]) tips.push(p);
      },
    };
    withFieldSeed(734, () => groundTile(g as FieldG, op, { ...soil, cleared }, 5 * 32, 6 * 32, 32, far));
    return tips;
  };
  const original = spikes();
  let best = 0;
  let target = { x: 0, z: 0 };
  spikes((x, z, tip) => {
    if (tip && Math.hypot(tip.x - x, tip.z - z) > best) {
      best = Math.hypot(tip.x - x, tip.z - z);
      target = { x: tip.x, z: tip.z };
    }
    return false;
  });
  assert.ok(best > 4);
  const { cleared } = clearances([], [], {
    plan: { jobs: [], camps: [], finds: [], caches: [target], exit: { name: 'Exit', x: 500, z: 0 } },
  });
  const kept = spikes(cleared);
  assert.ok(kept.length && kept.length < original.length);
  assert.ok(kept.every(([x, , z]) => !cleared(x, z)));
  assert.deepEqual(spikes(cleared, true), kept);
  const known = new Set(original.map((p) => p.join()));
  assert.ok(kept.every((p) => known.has(p.join())));
});

test('only wet outcrops must rebuild for a crater ten metres across the tile boundary, as far as they strew', () => {
  const cut = { x: 10, z: 32, radius: 1, depth: 0.4 };
  for (const province of provinces) {
    const wear = new FieldWear({ ...region, province }, []);
    wear.take({ parts: [], craters: [cut] }, 0);
    assert.equal(wear.tileCuts(136)?.[0], cut);
    const wet = province.terrain === 'ocean' || province.terrain === 'spore';
    assert.equal(wear.tileCuts(135)?.[0], wet ? cut : undefined, province.id);
    assert.equal(wear.coverCuts(15, 16), undefined);
    assert.equal(wear.coverCuts(16, 16)?.cuts[0], cut);
    // Six metres is the furthest that a seedling roots north or south of its stand.
    wear.take({ parts: [], craters: [{ ...cut, z: 8 }] }, 1);
    assert.equal(wear.tileCuts(119), undefined, province.id);
  }
});

test('a crater marks the tile of every seedling it takes, however far outside that tile the seedling roots', () => {
  const old = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture)),
    wear = new FieldWear(region, []);
  try {
    let strays = 0;
    for (let id = 0; id < 256; id++) {
      const [left, top] = [(id % 16) * 128 - region.radius, Math.floor(id / 16) * 128 - region.radius];
      const roots: XZ[] = [];
      const g: Pick<G, 'sprite' | 'quad' | 'tri'> = {
        ...{ quad() {}, tri() {} },
        sprite: (_image, x, _y, z) => void roots.push({ x, z }),
      };
      outcrops(g as G, region, paint.wear, left, top, 128, id);
      for (const { x, z } of roots) {
        if (x >= left && x < left + 128 && z >= top && z < top + 128) continue;
        strays++;
        // The crater lies as far outside the tile as it can and still take the seedling.
        for (const [dx, dz] of [
          [-1.5, 0],
          [1.5, 0],
          [0, -1.5],
          [0, 1.5],
        ] as const) {
          const craters = [{ x: x + dx, z: z + dz, radius: 1.4, depth: 0.5 }];
          if (!disturbed(craters, x, z)) continue;
          wear.take({ parts: [], craters }, 0);
          assert.ok(wear.tileCuts(id), `${x} ${z} of ${id}`);
        }
      }
    }
    assert.ok(strays > 500);
  } finally {
    flora.splice(0, flora.length, ...old);
  }
});

test('a raised rim, a lip-only change, and a furrow cross only the affected tiles', () => {
  const wear = new FieldWear(region, []);
  const cut = { x: -10, z: 20, tx: 65, tz: 20, radius: 2, depth: 0.7, lip: 0.15 };
  wear.take({ parts: [], craters: [cut] }, 0);
  const key = wear.tileKey(136),
    cover = wear.coverCuts(16, 16)?.key;
  assert.ok(key && cover && wear.coverCuts(15, 16) && wear.coverCuts(17, 16));
  assert.equal(wear.coverCuts(16, 15), undefined);
  assert.equal(wear.coverCuts(18, 16), undefined);
  assert.equal(depthOf([cut], 23.07, 22.64), 0);
  assert.ok(disturbed([cut], 23.07, 22.64));
  assert.equal(disturbed([cut], 23.07, 23), false);
  // A root nearly a whole triangle away from a corner that a lip only just lifts goes with it.
  const pit = [{ x: 3.22, z: 3.22, radius: 2.5, depth: 0.5, lip: 0.2 }];
  let moved = 0;
  for (let i = 0; i < 17; i++)
    for (let j = 0; j < 17; j++) {
      if (depthOf(pit, i * 0.4, j * 0.4) === 0) continue;
      moved++;
      assert.ok(
        disturbed(pit, (i - 0.98) * 0.4, (j + 0.01) * 0.4) && disturbed(pit, (i + 0.01) * 0.4, (j - 0.98) * 0.4),
      );
    }
  assert.ok(moved > 150);
  wear.take({ parts: [], craters: [{ ...cut, lip: 0.25 }] }, 1);
  assert.notEqual(wear.tileKey(136), key);
  assert.notEqual(wear.coverCuts(16, 16)?.key, cover);
  wear.reset();
  assert.equal(wear.tileCuts(136), undefined);
  assert.equal(wear.coverCuts(16, 16), undefined);
});

test('a glade preserves every other seeded tree, and a strike removes only local roadside growth', () => {
  const old = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture));
  try {
    const roots: Parameters<G['sprite']>[] = [];
    const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'rod' | 'sprite'> = {
      ground() {},
      tri() {},
      quad() {},
      rod() {},
      sprite(...args) {
        roots.push(args);
      },
    };
    const canopy = (cleared: Cleared = () => false, cuts?: readonly Cut[]) => {
      roots.length = 0;
      const planting = { ...paint, cleared };
      withFieldSeed(734, () => groundTile(g as FieldG, region, planting, 5 * 32, 6 * 32, 32, false, cuts));
      return roots.slice();
    };
    const trees = canopy();
    assert.ok(trees.length > 10);
    const [, x, , z] = trees[2]!;
    const { cleared } = clearances([], [{ x, z }]);
    assert.deepEqual(
      canopy(cleared),
      trees.filter(([, u, , v]) => !cleared(u, v)),
    );
    const pit = [{ x, z, radius: 1.4, depth: 0.4 }],
      standing = canopy(undefined, pit);
    assert.ok(standing.length < trees.length);
    assert.deepEqual(
      standing,
      trees.filter(([, u, , v]) => !disturbed(pit, u, v)),
    );
    const draw = verges(region, paint);
    roots.length = 0;
    for (let i = 0; i < 256; i++) draw(g, i);
    assert.ok(roots.length > 10);
    const [, u, , v] = roots[0]!;
    const id = Math.floor((u + region.radius) / 128) + 16 * Math.floor((v + region.radius) / 128);
    roots.length = 0;
    draw(g, id);
    const before = roots.slice();
    const cut = { x: u, z: v, radius: 1.4, depth: 0.4 };
    roots.length = 0;
    draw(g, id, [cut]);
    assert.ok(roots.length < before.length);
    assert.deepEqual(
      roots,
      before.filter(([, x, , z]) => !disturbed([cut], x, z)),
    );
    for (const [, x, , z, , , , leaf] of before) {
      assert.ok(typeof leaf === 'object');
      assert.equal(leaf.dx, region.height(x + 0.5, z) - region.height(x - 0.5, z));
      assert.equal(leaf.dz, region.height(x, z + 0.5) - region.height(x, z - 0.5));
    }
  } finally {
    flora.splice(0, flora.length, ...old);
  }
});

test('a clearing leaves no stone, crystal or glass on its own ground, and every one beyond it as it was', () => {
  const middle = 5.5 * 128 - region.radius;
  // The crystal world has spikes, hewn rock and loose stones. The storm world has rods of glass too.
  for (const province of [provinces[5], provinces[6]]) {
    const shapes = (cleared: Cleared = () => false) => {
      const drawn: { key: string; beyond: boolean }[] = [];
      const shape = (...args: readonly unknown[]) => {
        const corners = args.filter((v): v is Point => Array.isArray(v));
        drawn.push({ key: JSON.stringify(args), beyond: corners.every(([x]) => x > middle + 15) });
      };
      const g: Partial<FieldG> = { ground() {}, sprite() {}, tri: shape, quad: shape, rod: shape };
      const planting = { ...paint, cleared };
      withFieldSeed(734, () => groundTile(g as FieldG, { ...region, province }, planting, 5 * 32, 6 * 32, 32));
      return drawn;
    };
    const all = shapes(),
      half = shapes((x) => x < middle),
      kept = new Set(half.map(({ key }) => key)),
      known = new Set(all.map(({ key }) => key));
    assert.equal(shapes(() => true).length, 0, province.id);
    assert.ok(half.length > 50 && half.length < all.length - 50, province.id);
    assert.ok(half.every(({ key }) => known.has(key)));
    assert.ok(all.every(({ key, beyond }) => !beyond || kept.has(key)));
  }
});

test('urban beds avoid alleys and angled vehicles, and narrow troughs plant along the kerb in either orientation', () => {
  const city = planCity(7314);
  const free = {
    ...city,
    blocks: [],
    streets: [],
    rails: [],
    cars: [],
    cut: { ...city.cut, x0: 65, x1: 80 },
    line: { ...city.line, x: 43 },
  };
  assert.ok(roomForBed(free, 2, 2, 1.1, 2.6));
  const car = { x: 0, z: 0, kind: 'bus', yaw: Math.PI / 4, paint: 0, wreck: true } as const;
  const road = { ...free, cars: [car] };
  assert.ok(!roomForBed(road, 4, 4, 1.1, 2.6) && roomForBed(road, -4, 4, 1.1, 2.6));
  const block = {
    ...city.blocks[0]!,
    x0: -8,
    x1: 8,
    z0: -8,
    z1: 8,
    buildings: [],
    alleys: [{ x0: -3, x1: 3, z0: -8, z1: 8 }],
  };
  const alley = { ...free, blocks: [block] };
  assert.ok(!roomForBed(alley, 3.4, 2, 1.1, 2.6) && roomForBed(alley, 4, 2, 1.1, 2.6));
  supplied(() => {
    for (const [w, d] of [
      [1.1, 2.6],
      [2.6, 1.1],
    ] as const) {
      let shoots = 0;
      const g: Pick<G, 'sprite' | 'box'> = {
        box() {},
        sprite(img, x, y, z, _w, h) {
          assert.equal(img, atlas);
          assert.ok(Math.abs(x - 10) < w / 2 - 0.18 && Math.abs(z - 13) < d / 2 - 0.18);
          assert.ok(h < 0.35 && y < 0.76 && y + h > 0.76);
          shoots++;
        },
      };
      const kit = siteKit(g as G, 10, 0, 13, 0, 51);
      planter(colony(kit, 'frost'), 0, 0, w, d, 23, 0);
      assert.ok(shoots >= 2);
      shoots = 0;
      planter(
        colony(kit, 'frost', (x, z) => Math.hypot(x - 10, z - 13) < 2),
        0,
        0,
        w,
        d,
        23,
        0,
      );
      assert.equal(shoots, 0);
    }
  });
});
