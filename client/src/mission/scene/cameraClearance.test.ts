import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRIDGE_Z } from '../../platform/vessel.ts';
import type { Run } from '../run.ts';
import { cameraClearance, deckClearance, groundClearance, shotClearance, skyClear } from './cameraClearance.ts';
import type { Field } from './frame.ts';

function room(patch: Partial<Run> = {}) {
  return { step: 'search', walls: [], ramps: [], cover: [], craters: [], ...patch } as Run;
}
const at = (x: number, z: number, y = 1.62) => ({ x, y, z });
const close = (value: number, expected: number, tolerance = 1e-6) =>
  assert.ok(Math.abs(value - expected) < tolerance, `${value} versus ${expected}`);

test('a diagonal shoulder switch cannot cross a thin bulkhead, but the hole opens on the breach tick', () => {
  const seal: Run['walls'][number] = { x: 0.95, z: 198, w: 0.1, d: 0.6, high: 4.83, broken: -1, kind: 'frag' };
  const run = room({ walls: [seal] });
  const eye = at(0, 197),
    offset = at(2, 199);
  close(cameraClearance(run, eye, offset), 0.375);
  close(shotClearance(run, eye, offset), 0.45);
  seal.broken = 0;
  assert.equal(cameraClearance(run, eye, offset), 1);
  assert.equal(shotClearance(run, eye, offset), 1);
});

test('a standing look clears the seat, a low carry does not, and the bus opens at the flash', () => {
  const run = room({ rescue: { phase: 'carry', age: 1 } });
  assert.equal(cameraClearance(run, at(0, 430), at(0.6, 433, 2.1)), 1);
  close(cameraClearance(run, at(0, 429, 1.2), at(0, 432, 1.2)), 1.13 / 3);
  close(cameraClearance(run, at(-1, 434), at(-1, 437)), 1.1 / 3);
  const from = at(1, 427.6),
    to = at(1, 424.6);
  const confined = cameraClearance(run, from, to);
  close(confined, 1.07 / 3);
  run.rescue = { phase: 'blast', age: 0.519 };
  assert.equal(cameraClearance(run, from, to), confined);
  run.rescue = { phase: 'blast', age: 0.52 };
  assert.equal(cameraClearance(run, from, to), 1);
});

test('the intake shutter, moving vault leaves and fixed jambs clip independently', () => {
  const run = room({ contactClosed: true });
  close(cameraClearance(run, at(0, 285), at(0, 282)), 0.67 / 3);
  close(shotClearance(run, at(0, 285), at(0, 282)), 0.82 / 3);
  run.contactClosed = false;
  assert.equal(cameraClearance(run, at(0, 285), at(0, 282)), 1);
  // A shoulder touching the trim can look back across the room, but not through it.
  assert.equal(cameraClearance(run, at(2.7, 284.6), at(0, 284.6)), 1);
  assert.equal(cameraClearance(run, at(2.7, 284.6), at(4, 284.6)), 0);
  assert.equal(cameraClearance(run, at(2.7, 284.6), at(2.7, 282)), 0);
  run.door = 0;
  close(cameraClearance(run, at(0, -78), at(0, -81)), 1.26 / 3);
  run.door = 0.565;
  assert.equal(cameraClearance(run, at(0, -78), at(0, -81)), 1);
  assert.ok(cameraClearance(run, at(1.6, -78), at(1.6, -81)) < 1);
  run.door = 1;
  assert.equal(cameraClearance(run, at(1.6, -78), at(1.6, -81)), 1);
  assert.ok(cameraClearance(run, at(2.6, -78), at(2.6, -81)) < 1);
});

test('passage sides clip transverse travel and catch a bend between two clear endpoints', () => {
  const run = room();
  close(cameraClearance(run, at(0, 418), at(-2, 418)), 1.28 / 2);
  close(shotClearance(run, at(0, 418), at(-2, 418)), 1.43 / 2);
  const from = at(-1.1, 414),
    to = at(-1.9, 412);
  assert.equal(cameraClearance(run, from, from), 1);
  assert.equal(cameraClearance(run, to, to), 1);
  close(cameraClearance(run, from, to), 0.18 / 0.8);
  close(shotClearance(run, from, to), 0.33 / 0.8);
  assert.ok(cameraClearance(run, to, from) < 0.5);
});

test('the floor follows the grade, and only the torn section has no crown', () => {
  const run = room();
  const from = at(-4.5, 408, 2),
    to = at(-4.5, 408, -1);
  close(shotClearance(run, from, to), 1.2 / 3);
  close(cameraClearance(run, from, to), (1.2 - 0.15 * Math.hypot(1, 0.16)) / 3);
  close(shotClearance(run, at(0, 418, 2), at(0, 418, 5)), (4.2542 - 2) / 3);
  assert.equal(cameraClearance(run, at(-15, 8, 5), at(-15, 8, 9)), 1);
});

test('a level camera cannot cut through a ramp crest that it clears at both ends', () => {
  const run = room({
    ramps: [
      { x0: 10.8, x1: 14.2, y0: 0, y1: 1.2, z0: 189, z1: 204 },
      { x0: 14.2, x1: 15.6, y0: 1.2, y1: 1.2, z0: 189, z1: 204 },
      { x0: 15.6, x1: 19, y0: 1.2, y1: 0, z0: 189, z1: 204 },
    ],
  });
  const start = at(10.8, 196, 0.75),
    end = at(19, 196, 0.75);
  close(shotClearance(run, start, end), ((0.75 / 1.2) * 3.4) / 8.2);
  assert.ok(cameraClearance(run, start, end) < shotClearance(run, start, end));
  close(cameraClearance(run, at(23, 191), at(23, 188)), 1.01 / 3);
  close(cameraClearance(run, at(7, -67), at(9, -67)), 0.59 / 2);
});

test('damaged cover, the relay and deformed ground affect exterior camera distance', () => {
  const cover = { x: 5, z: -110, hp: 1, high: 1.8, side: false, at: 0, dx: 0, dz: 0, scar: 0 };
  const run = room({ step: 'siege', cover: [cover], craters: [{ x: 3, z: -107, radius: 2, depth: 0.36 }] });
  const eye = at(5, -109),
    end = at(5, -112);
  close(shotClearance(run, eye, end), 0.66 / 3);
  close(cameraClearance(run, eye, end), 0.51 / 3);
  cover.hp = 0;
  assert.equal(cameraClearance(run, eye, end), 1);
  close(cameraClearance(run, at(0, -101, 1), at(0, -101, -1)), (1 - 0.122 - 0.15) / 2, 0.001);
  close(cameraClearance(run, at(3, -107, 1), at(3, -107, -1)), (1 + 0.36 - 0.15) / 2, 0.001);
  close(cameraClearance(run, at(0, -88), at(0, -85)), 1.68 / 3);
});

test('drill and orbit cameras use their own hulls where campaign passage coordinates overlap', () => {
  const drill = room();
  assert.equal(cameraClearance(drill, at(0, 0), at(0, 3), true), 1);
  close(cameraClearance(drill, at(0, 0), at(-4, 0), true), 2.9 / 4);
  const orbit = room({ step: 'orbit' });
  assert.equal(cameraClearance(orbit, at(0, -6.15), at(0, -3)), 1);
  close(cameraClearance(orbit, at(0, 3), at(-3, 3)), 1.75 / 3);
  close(cameraClearance(orbit, at(0, 4), at(0, 4, 4)), (3.23 - 0.15 - 1.62) / (4 - 1.62));
  const console = { x: 2.65, z: 0, w: 1.21, d: 3.844 };
  close(deckClearance(at(0, 0), at(3, 0), [console]), (2.65 - 1.21 / 2 - 0.15) / 3);
});

test('the bridge boom clears the table, bow and side galleries', () => {
  const orbit = room({ step: 'orbit' });
  const limit = (from: ReturnType<typeof at>, to: ReturnType<typeof at>) => cameraClearance(orbit, from, to);
  close(limit(at(0, -9), at(0, -12)), (2.8 - 1.83) / 3);
  close(limit(at(-2, -10.3), at(2, -10.3)), (2 - Math.sqrt(1.83 ** 2 - 1.5 ** 2)) / 4);
  close(limit(at(0, -15), at(0, -18)), (5.56 - 3.2) / 3);
  for (const side of [-1, 1]) {
    close(limit(at(3 * side, -11.8), at(6 * side, -11.8)), (5.56 - 3) / 3);
  }
});

test('the camera can rise above the former aft bays and the window pads up to the scanner clearance', () => {
  const orbit = room({ step: 'orbit' });
  for (const bearing of [-158, -138, 138, 158, -72, -36, 36, 72]) {
    const angle = (bearing * Math.PI) / 180;
    const x = 4.75 * Math.sin(angle);
    const z = BRIDGE_Z - 4.75 * Math.cos(angle);
    const eye = at(x, z);
    assert.equal(cameraClearance(orbit, eye, at(x, z, 3.9)), 1);
    close(cameraClearance(orbit, eye, at(x, z, 4.5)), (4.06 - 0.15 - eye.y) / (4.5 - eye.y));
  }
});

test('the shoulder can pass through the open bridge entrance but cannot cross the side of its jamb', () => {
  assert.equal(deckClearance(at(0, -8.26), at(0.77, -4.66), []), 1);
  assert.equal(deckClearance(at(0, -4.66), at(0.77, -8.26), []), 1);
  close(deckClearance(at(0, -6.15), at(2, -6.15), []), 1.35 / 2);
});

test('neither the shoulder nor the sight line can peer through the seal or a loaded cabinet', () => {
  const rack = { broken: -1, supply: { x: -1.65, z: 304 }, near: -1, taken: -1, slots: [] };
  const run = room({ rack });
  const eye = at(0, 302),
    behind = at(0, 298);
  close(cameraClearance(run, eye, behind), 1.67 / 4);
  close(shotClearance(run, eye, behind), 1.82 / 4);
  close(shotClearance(run, at(-1.65, 305, 0.1), at(-1.65, 303, 0.1)), 0.75 / 2);
  run.rack = {
    ...rack,
    broken: 0,
    slots: [{ foundry: 'Crimson', weapon: 'Claret', variant: 0, sight: 1, x: -2.92, z: 298.2 }],
  };
  assert.equal(shotClearance(run, eye, behind), 1);
  assert.equal(cameraClearance(run, eye, behind), 1);
  const side = at(-3.1, 298.2);
  close(shotClearance(run, at(0, 298.2), side), 2.92 / 3.1);
  close(cameraClearance(run, at(0, 298.2), side), 2.77 / 3.1);
  assert.equal(shotClearance(run, at(0, 298.2, 3.7), at(-3.1, 298.2, 3.7)), 1);
});

test('the shoulder clears the raised case lid, torn lintel and overhead placard while shot rays keep the room hull', () => {
  const run = room({
    rack: {
      broken: 1.3,
      supply: { x: -1.65, z: 304 },
      near: -1,
      taken: -1,
      slots: [{ foundry: 'Jovian', weapon: 'Horizon', variant: 0, sight: 1, x: -2.92, z: 298.2 }],
    },
  });
  for (const [start, end] of [
    [at(-1.65, 305, 0.55), at(-1.65, 303, 0.55)],
    [at(0, 301, 3.73), at(0, 299, 3.73)],
    [at(0, 298, 3.18), at(0, 296, 3.18)],
  ] as const) {
    const limit = cameraClearance(run, start, end);
    assert.ok(limit > 0 && limit < 1);
    assert.equal(shotClearance(run, start, end), 1);
  }
  assert.equal(cameraClearance(run, at(0, 298, 2.5), at(0, 296, 2.5)), 1);
});

test('on open ground the lens stops short of a turned wall, looks over a rail, and never goes under a hill', () => {
  let standing = true;
  /** Ground that rises behind the eye, with one solid on it. */
  class Ground {
    readonly solids: Field['solids'];
    readonly rise: number;
    constructor(part: Partial<Field['solids'][number]>, rise = 0) {
      this.solids = [{ x: 0, y: 11.5, z: 2, w: 8, h: 3, d: 0.4, yaw: 0, ...part }];
      this.rise = rise;
    }
    stands() {
      return !!this.solids.length && standing;
    }
    height(_x: number, z: number) {
      return 10 + Math.max(0, z) * this.rise;
    }
  }
  const field = (...given: ConstructorParameters<typeof Ground>) => new Ground(...given) as unknown as Field;
  const eye = at(0, 0, 11.6),
    back = at(0, 3, 12.1);
  const room = (ground: Field) => groundClearance(ground, eye)({} as Run, eye, back);
  const behind = room(field({}));
  assert.ok(behind > 0.4 && behind < 0.6, `${behind} of the way to a wall two metres back`);
  // Turned a quarter, the same wall runs along the view instead of across it.
  assert.equal(room(field({ x: 2, yaw: Math.PI / 2 })), 1);
  // An eighth of a turn brings its south-west end toward the eye, as the rules turn it.
  assert.ok(room(field({ x: -2.6, z: 4.4, yaw: Math.PI / 4 })) !== room(field({ x: 2.6, z: 4.4, yaw: Math.PI / 4 })));
  assert.equal(room(field({ y: 10.5, h: 1 })), 1, 'a rail a metre high is under the lens');
  assert.ok(room(field({ x: 90 }, 1.4)) < 1, 'the hill behind is higher than the lens');
  standing = false;
  assert.equal(room(field({})), 1, 'a wall that fell is in nobody\u2019s way');
});

test('a hill or a standing wall hides the sky behind it, and nothing over or beside the line of sight does', () => {
  const eye = at(0, 0);
  const wall = { x: 0, y: 5, z: -40, w: 30, h: 10, d: 1, yaw: 0 };
  let up = true;
  const field = (part = {}, hill = -Infinity) =>
    ({
      height: (_x: number, z: number) => (z < -200 ? hill : 0),
      solids: [{ ...wall, ...part }],
      stands: () => up,
    }) as unknown as Field;
  const low = [0, 0.1, -1] as const,
    high = [0, 0.5, -1] as const;
  assert.equal(skyClear(field(), eye, low), false);
  assert.equal(skyClear(field(), eye, high), true, 'over the wall');
  assert.equal(skyClear(field({ z: 40 }), eye, low), true, 'it is behind them');
  assert.equal(skyClear(field({ x: 40 }), eye, low), true, 'it is to one side');
  // Turned a quarter, only its end is in the way.
  assert.equal(skyClear(field({ x: 3, yaw: Math.PI / 2 }), eye, low), true);
  assert.equal(skyClear(field({ y: 40 }), eye, low), true, 'under a bridge');
  up = false;
  assert.equal(skyClear(field(), eye, low), true, 'it fell');
  assert.equal(skyClear(field({}, 90), eye, high), true);
  assert.equal(skyClear(field({}, 400), eye, high), false);
});

test('the shoulder boom crosses beneath the high end of a flight but stops against the treads', () => {
  const field = {
    solids: [{ x: 0, y: 2, z: 0, w: 2.4, h: 4, d: 6, yaw: 0, stair: 1 }],
    stands: () => true,
    height: () => 0,
  } as unknown as Field;
  const eye = at(-2, 2, 1.6);
  const reach = groundClearance(field, eye);
  assert.equal(reach({} as Run, eye, at(2, 2, 1.6)), 1);
  const through = reach({} as Run, eye, at(1.2, 2, 4.8));
  assert.ok(through > 0.35 && through < 0.6);
});
