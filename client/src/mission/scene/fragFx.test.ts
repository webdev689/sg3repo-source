// Where a Frag's burst lies: its dust and its steel on the floor it went off on, a house's or a bridge's too.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldG, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { fragBurstFX, fragImpactFX } from './fragFx.ts';
import { type Field, type Frame, setFrame } from './frame.ts';
import { craterDepth } from './level.ts';
import { REF_SCREEN } from './screen.ts';
import { PIXELS } from '../render/repaintedForTests.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => PIXELS;
} as unknown as typeof OffscreenCanvas;

const street = 20,
  storey = 23.6,
  bridge = 30;
/** How far over a floor a Frag lies on it. */
const rest = 0.08;
const open: Partial<Field> = { height: () => street, solids: [] };
/** The street with a house's floor over it, `wide` metres each way. */
const floored = (wide: number): Partial<Field> => {
  const slab = { x: 0, y: storey - 0.12, z: 0, w: wide, h: 0.24, d: wide, yaw: 0, ceiling: true, building: 'house' };
  return { ...open, solids: [slab] };
};
/** The street with a house's ground floor on it, `wide` metres each way. */
const housed = (wide: number): Partial<Field> => {
  const slab = { x: 0, y: street + 0.06, z: 0, w: wide, h: 0.12, d: wide, yaw: 0, building: 'house' };
  return { ...open, solids: [slab] };
};
/** The same with a road's bridge over it. */
const bridged = (wide: number): Partial<Field> => ({
  ...open,
  height: (x, _z, from = Infinity) => (Math.abs(x) < wide / 2 && bridge <= from ? bridge : street),
});

/** What a burst at a height of `y` shows `age` seconds after the fuse: its puffs, its steel and all its heights. */
function burst(on: Partial<Field>, y: number, age: number, craters: object[] = [], wave?: Point, grade: 0 | 1 | 2 = 0) {
  const [puffs, steel, heights] = [[] as Point[], [] as Point[], [] as number[]];
  const g = {
    cam: { x: 0, y: y + 1.6, z: 9, yaw: 0, pitch: 0, atmosphere: wave && { weather: { wave } } },
    sprite: (_picture: unknown, ...at: Point) => void (puffs.push(at), heights.push(at[1])),
    box: (...at: Point) => void (steel.push(at), heights.push(at[1])),
    rod: (a: Point, b: Point) => void heights.push(a[1], b[1]),
    tri: (a: Point, b: Point, c: Point) => void heights.push(a[1], b[1], c[1]),
    glow: (_x: number, high: number) => void heights.push(high),
    light: (_x: number, high: number) => void heights.push(high),
  } as unknown as FieldG;
  const field = { stands: () => true, ...on };
  setFrame({ g, field, run: { craters } as unknown as Run, prefs: {}, screen: REF_SCREEN } as unknown as Frame);
  fragBurstFX(0, y, 0, age, false, 3, [], grade);
  return { puffs, steel, heights };
}

test('a burst upstairs, on a bridge or under one lies on that floor as it would on the ground', () => {
  for (const [on, floor, name] of [
    [floored(60), storey, 'upstairs'],
    [bridged(60), bridge, 'on a bridge'],
    [bridged(60), street, 'under a bridge'],
    [housed(60), street + 0.12, 'on a ground floor'],
  ] as const)
    for (const age of [0.02, 0.12, 0.4, 0.8, 1.15, 1.6]) {
      const [seen, wanted] = [burst(on, floor + rest, age), burst(open, street + rest, age)];
      assert.equal(seen.puffs.length, wanted.puffs.length, `puffs of dust and smoke ${name}, after ${age} s`);
      const off = Math.max(...seen.heights.map((y, i) => Math.abs(y - floor - (wanted.heights[i]! - street))));
      assert.ok(off < 1e-6, `${off.toFixed(2)} m off its floor ${name}, after ${age} s`);
    }
});

test('an impact throws the same sparks however low the ground lies', () => {
  const sparks = (level: number) => {
    let seen = 0;
    const g = { cam: { x: 0, y: level + 1.6, z: 9, yaw: 0, pitch: 0 }, rod: () => void seen++, glow() {} };
    const field = { stands: () => true, height: () => level, solids: [] };
    setFrame({ g, field, run: { craters: [] }, prefs: {}, screen: REF_SCREEN } as unknown as Frame);
    for (let frame = 0; frame < 15; frame++) fragImpactFX(0, level + rest, 0, frame / 60, false, 3);
    return seen;
  };
  assert.ok(sparks(street) > 20);
  assert.deepEqual([0, -12].map(sparks), [sparks(street), sparks(street)]);
});

test('what flies past the edge of a floor falls from there, and is never on the ground in one step', () => {
  for (const [on, floor, name] of [
    [floored(4), storey, 'upstairs'],
    [bridged(4), bridge, 'on a bridge'],
  ] as const) {
    const last = new Map<string, number>();
    let past = 0;
    for (let frame = 0; frame < 130; frame++) {
      const age = frame / 60,
        { puffs, steel } = burst(on, floor + rest, age);
      if (age < 0.5) assert.ok(Math.min(...puffs.map(([, y]) => y)) > floor, `the dust stays up ${name}`);
      for (const [x, y, z] of steel) {
        const over = Math.abs(x) < 2 && (name === 'on a bridge' || Math.abs(z) < 2);
        assert.ok(y > (over ? floor : street), `${y.toFixed(2)} ${name}, after ${age.toFixed(2)} s`);
        if (y < floor) past++;
        // Each piece keeps its own way out from the middle.
        const way = Math.atan2(z, x).toFixed(5),
          drop = (last.get(way) ?? y) - y;
        assert.ok(drop < 0.5, `one drops ${drop.toFixed(2)} m between two frames ${name}`);
        last.set(way, y);
      }
    }
    assert.ok(past > 20, `${past} seen below the floor ${name}`);
  }
});

test('a burst keeps its ring of dust as it digs its pit, and its steel comes to rest in it', () => {
  const pit = [{ x: 0, z: 0, radius: 2.6, depth: 0.35 }];
  const [flat, dug] = [burst(open, street + rest, 0.12), burst(open, street + rest, 0.12, pit)];
  assert.equal(dug.puffs.length, flat.puffs.length);
  const lying = burst(open, street + rest, 0.8, pit).steel.filter(([x, y, z]) => {
    const over = y - street + craterDepth(x, z);
    assert.ok(over > 0);
    return over < 0.04 && craterDepth(x, z) > 0.05;
  });
  assert.ok(lying.length > 3, `${lying.length} pieces lie in the pit`);
});

test('a burst beside a tower reads its floors once a frame at the most, and not for every piece it throws', () => {
  let reads = 0;
  const floor = (i: number) => {
    const slab = { x: 14, y: street + 3.6 * i, z: 0, w: 12, h: 0.24, d: 12, ceiling: true, building: 'tower' };
    return Object.defineProperty(slab, 'yaw', { get: () => (reads++, 0) }) as typeof slab & { yaw: number };
  };
  const tower = { ...open, solids: Array.from({ length: 40 }, (_, i) => floor(i + 1)) };
  burst(tower, street + rest, 0.12);
  assert.ok(reads <= tower.solids.length, `${reads} reads of ${tower.solids.length} floors in one frame`);
});

test('turning the wind carries the same smoke across the field without changing its rise', () => {
  const plume = (wave?: Point) => burst(open, street + rest, 1.1, [], wave).puffs;
  const east = plume([1, 0, 0]);
  const south = plume([0, 1, 0]);
  assert.deepEqual(east, plume(), 'indoor draught');
  assert.ok(east.length > 0);
  assert.equal(south.length, east.length);
  for (const [i, [x, y, z]] of east.entries()) {
    const [a, b, c] = south[i]!;
    assert.equal(y, b);
    assert.ok(x > a && Math.abs(x - a - (c - z)) < 1e-7);
  }
});

test('the same fragments travel farther at higher grades while keeping their height and timing', () => {
  const common = burst(open, street + rest, 0.22).steel;
  assert.ok(common.length > 10);
  for (const [grade, reach] of [
    [1, 5.6],
    [2, 6.4],
  ] as const) {
    const graded = burst(open, street + rest, 0.22, [], undefined, grade).steel;
    assert.equal(graded.length, common.length);
    for (const [i, [x, y, z]] of graded.entries()) {
      const [a, b, c] = common[i]!;
      assert.equal(y, b);
      assert.ok(Math.abs(Math.hypot(x, z) - (Math.hypot(a, c) * reach) / 4.8) < 1e-8);
    }
  }
});
