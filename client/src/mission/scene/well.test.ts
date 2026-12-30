// Where a gravity well lies: on the floor whoever fell there stood on, a house's or the open ground. So do an Inferno's
// burst and a Vortex.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldG, Point } from '../render/g.ts';
import { PIXELS } from '../render/repaintedForTests.ts';
import type { Run } from '../run.ts';
import { type Field, type Frame, setFrame } from './frame.ts';
import { infernoBurst } from './inferno.ts';
import { REF_SCREEN } from './screen.ts';
import { vortex } from './vortex.ts';
import { gravityWell } from './well.ts';

const brush = new Proxy(PIXELS, { get: (own, key): unknown => Reflect.get(own, key) ?? (() => {}), set: () => true });
globalThis.OffscreenCanvas = class {
  getContext = () => brush;
} as unknown as typeof OffscreenCanvas;
const street = 20,
  storey = 23.6;
const slab = { x: 0, y: storey - 0.12, z: 0, w: 60, h: 0.24, d: 60, yaw: 0, ceiling: true, building: 'house' };
const open: Partial<Field> = { height: () => street, solids: [] };
const house: Partial<Field> = { ...open, solids: [slab] };
/** A fort's roof, which nothing marks as one, and a container as high. */
const fort = { ...{ x: 0, y: storey - 0.2, z: 0 }, ...{ w: 8, h: 0.4, d: 5.8, yaw: 0 } };
const container = { ...fort, y: (street + storey) / 2, w: 12, h: storey - street, d: 9 };

/** All that is shown a moment after each opened over a point, its feet at `y`. */
const shown = {
  well: (y: number) => gravityWell({ x: 0, y, z: 0, born: 0, until: 2, radius: 4.8 }),
  inferno: (y: number) => infernoBurst({ x: 0, y: y + 0.08, z: 0, seed: 41 }, 0.1),
  vortex: (y: number) => vortex({ x: 0, y: y + 0.08, z: 0 }, 1),
};
/** The heights of what `draw` shows on `on`, its feet at `y`. */
function heights(on: Partial<Field>, y: number, draw = shown.well) {
  const seen: number[] = [];
  const g = {
    cam: { x: 0, y: y + 1.6, z: 9, yaw: 0, pitch: 0 },
    rod: (a: Point, b: Point) => void seen.push(a[1], b[1]),
    tile: (_cel: unknown, ...corners: Point[]) => void seen.push(...corners.slice(0, 4).map((corner) => corner[1])),
    box: (_x: number, high: number) => void seen.push(high),
    sprite: (_cel: unknown, _x: number, high: number) => void seen.push(high),
    glow: (_x: number, high: number) => void seen.push(high),
    light: (_x: number, high: number) => void seen.push(high),
  } as unknown as FieldG;
  const field = { stands: () => true, ...on };
  setFrame({
    g,
    field,
    run: { t: 1, craters: [], ramps: [] } as unknown as Run,
    profile: {},
    prefs: {},
    screen: REF_SCREEN,
  } as unknown as Frame);
  draw(y);
  return seen;
}

for (const [what, draw] of Object.entries(shown))
  test(`${what}: it lies on the floor it opened on, as it would on the ground`, () => {
    /** How high over `floor` it shows anything, each height once. */
    const rises = (on: Partial<Field>, floor: number) =>
      [...new Set(heights(on, floor, draw).map((y) => (y - floor).toFixed(3)))].sort();
    const ground = rises(open, street);
    assert.ok(ground.length > 10 && ground.every((rise) => Number(rise) > 0));
    for (const [floor, name] of [
      [storey, 'upstairs'],
      [street, 'in the street under a house’s floor'],
    ] as const)
      assert.deepEqual(rises(house, floor), ground, name);
    assert.deepEqual(rises({ ...open, solids: [fort] }, storey), ground, 'on the roof of a fort');
    assert.deepEqual(rises({ ...open, solids: [fort] }, street), ground, 'under it');
  });

for (const [what, draw] of Object.entries({ well: shown.well, vortex: shown.vortex }))
  test(`${what}: from up on a container it lies in the street`, () =>
    assert.deepEqual(heights({ ...open, solids: [container] }, storey, draw), heights(open, street, draw)));
