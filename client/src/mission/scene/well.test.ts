// Where a gravity well lies: on the floor whoever fell there stood on, a house's or the open ground.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldG, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { type Field, type Frame, setFrame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { gravityWell } from './well.ts';

const street = 20,
  storey = 23.6;
const slab = { x: 0, y: storey - 0.12, z: 0, w: 60, h: 0.24, d: 60, yaw: 0, ceiling: true, building: 'house' };
const open: Partial<Field> = { height: () => street, solids: [] };
const house: Partial<Field> = { ...open, solids: [slab] };

/** The heights of all a well shows a second after it opened, its feet at `y`. */
function heights(on: Partial<Field>, y: number) {
  const seen: number[] = [];
  const g = {
    cam: { x: 0, y: y + 1.6, z: 9, yaw: 0, pitch: 0 },
    rod: (a: Point, b: Point) => void seen.push(a[1], b[1]),
    glow: (_x: number, high: number) => void seen.push(high),
    light: (_x: number, high: number) => void seen.push(high),
  } as unknown as FieldG;
  const field = { stands: () => true, ...on };
  setFrame({
    g,
    field,
    run: { t: 1, craters: [] } as unknown as Run,
    prefs: {},
    screen: REF_SCREEN,
  } as unknown as Frame);
  gravityWell({ x: 0, y, z: 0, born: 0, until: 2, radius: 4.8 });
  return seen;
}

test('a gravity well lies on the floor it opened on, as it would on the ground', () => {
  const ground = heights(open, street).map((y) => y - street);
  assert.ok(ground.length > 100 && Math.min(...ground) > 0);
  for (const [floor, name] of [
    [storey, 'upstairs'],
    [street, 'in the street under a house’s floor'],
  ] as const) {
    const seen = heights(house, floor);
    const off = Math.max(...seen.map((y, i) => Math.abs(y - floor - ground[i]!)));
    assert.ok(seen.length === ground.length && off < 1e-6, `${off.toFixed(2)} m off its floor ${name}`);
  }
});
