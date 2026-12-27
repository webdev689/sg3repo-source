import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Host } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { beneath, footed, grade, laid, sloping, under } from './level.ts';
import { REF_SCREEN } from './screen.ts';
import { dropped, footing, seat } from './settled.ts';

/** Ground that climbs three metres in ten to the east and one in ten to the north, looked at to the north. */
const height = (x: number, z: number) => 5 + 0.3 * x - 0.1 * z;
const boxes: number[][] = [];
const g = { cam: { x: 0, y: 7, z: 6, yaw: 0, pitch: 0 }, box: (...args: number[]) => boxes.push(args) };
setFrame({
  run: { craters: [], step: 'loose' },
  prefs: {},
  profile: {},
  field: { height, facing: 0 },
  g,
  screen: REF_SCREEN,
} as unknown as Frame);
const near = (actual: number, expected: number, what: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, expected ${expected}`);

test('the line under whoever stands on a slope is over the ground uphill of their feet', () => {
  const feet = grade(2, 3),
    bed = footed(2, 3, feet + 0.044);
  assert.ok(bed.y > height(2 + 0.4, 3), 'over the foot uphill');
  near(bed.toward, -0.1, 'the ground falls toward the eye');
  assert.equal(bed.across, undefined, 'a picture that stands is never leaned');
  assert.deepEqual(footed(2, 3, feet + 1.2), { y: feet + 1.2, toward: 0 }, 'and up on something, its top');
});

test('whoever lies on a slope lies along it, and one that sinks goes under it', () => {
  const bed = laid(2, 3);
  near(bed.across!, 0.3, 'across the view');
  near(bed.toward, -0.1, 'toward the eye');
  const feet = grade(2, 3),
    body = { kind: 'husk', hp: 0, lift: feet, appearance: 1 } as unknown as Host;
  const lying = under(body, 2, 3, feet) as typeof bed,
    sinking = under(body, 2, 3, feet - 0.5) as typeof bed;
  assert.ok(lying.y > feet);
  near(lying.y - sinking.y, 0.5, 'as far as it has sunk');
  assert.equal(under({ ...body, hp: 9, appearance: 0.4 }, 2, 3, feet - 0.9), undefined, 'one coming out of the ground');
  near(sloping(2, 3, feet)!(3, 3), 0.3, 'its shadow climbs with the ground');
  assert.equal(sloping(2, 3, feet + 1.2), undefined, 'and lies level on what it is up on');
});

test('what is built stands on the highest ground under it, on a footing down to the lowest', () => {
  const ground = seat(4, 2, 1.6);
  near(ground.high, height(5.6, 0.4), 'its highest corner');
  near(ground.low, height(2.4, 3.6), 'its lowest');
  footing(4, 2, 1.6, ground, '#000000');
  const [, y, , , tall] = boxes.pop()! as [number, number, number, number, number];
  assert.ok(y + tall / 2 >= ground.high - 0.06 && y - tall / 2 <= ground.low, 'the footing closes the gap');
});

test('what was dropped touches the ground at every corner', () => {
  const { at } = dropped(4, 2, 0.7);
  for (const i of [-1, 0, 1])
    for (const j of [-1, 0, 1]) {
      const [x, y, z] = at(i * 0.7, 0, j * 0.7);
      near(y, height(x, z), `the corner ${i}, ${j}`);
    }
});

test('by the side of a bridge, what is on the deck lies level on it, and what is beside or under it on the soil', () => {
  const [bank, deck] = [5, 9];
  const over = (x: number, _z: number, from = Infinity) => (Math.abs(x) < 3 && deck <= from ? deck : bank);
  const run = { craters: [], step: 'loose' };
  setFrame({ run, prefs: {}, profile: {}, field: { height: over }, g, screen: REF_SCREEN } as unknown as Frame);
  for (const x of [-2.8, 2.8]) {
    near(laid(x, 0, deck + 0.046).across!, 0, `the lean of whoever lies at ${x} on the deck`);
    assert.equal(beneath(x, deck + 0.018, 0, 0.9)[1], undefined, `a soldier's dark at ${x} on the deck`);
    assert.equal(sloping(x, 0, deck), undefined, `a creature's dark at ${x} on the deck`);
  }
  for (const x of [2.8, 3.2])
    for (const side of [-0.4, 0.4]) near(sloping(x, 0, bank)!(x + side, 0), 0, `${side} m to the side of ${x}`);
});
