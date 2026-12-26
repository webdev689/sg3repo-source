import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flora, species, withFieldSeed } from '../field/kit.ts';
import { understory } from '../field/understory.ts';
import type { FieldG, G, Picture } from '../render/g.ts';
import { depthOf } from '../scene/fragments.ts';
import { clearances, disturbed } from './clearance.ts';
import { planter } from './cityLandmarks.ts';
import { planCity } from './cityPlan.ts';
import { roomForBed } from './cityStreets.ts';
import { colony } from './colony.ts';
import { siteKit } from './siteKit.ts';
import { verges } from './lanes.ts';
import { groundTile, paintField } from './ecology.ts';
import { barricade, FieldWear, type Cut } from './fieldDamage.ts';
import { scatter } from './groundCover.ts';
import { gridOf, step } from './land.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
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
    for (const test of [{ height: () => -0.1 }, { roadDistance: () => 7.5 }, { height: (x: number) => x + 400 }])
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
});

test('only wet outcrops must rebuild for a crater ten metres across the tile boundary', () => {
  const cut = { x: 10, z: 32, radius: 1, depth: 0.4 };
  for (const province of provinces) {
    const wear = new FieldWear({ ...region, province }, []);
    wear.take({ parts: [], craters: [cut] }, 0);
    assert.equal(wear.tileCuts(136)?.[0], cut);
    const wet = province.terrain === 'ocean' || province.terrain === 'spore';
    assert.equal(wear.tileCuts(135)?.[0], wet ? cut : undefined, province.id);
    assert.equal(wear.coverCuts(15, 16), undefined);
    assert.equal(wear.coverCuts(16, 16)?.cuts[0], cut);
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
    const canopy = (cleared: (x: number, z: number) => boolean = () => false) => {
      roots.length = 0;
      withFieldSeed(734, () => groundTile(g as FieldG, region, { ...paint, cleared }, 5 * 32, 6 * 32, 32));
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
