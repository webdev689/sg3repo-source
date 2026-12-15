import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Craft, Missile } from '../rules/flight.ts';
import { Chase } from './chase.ts';
import { Flat } from './flat.ts';
import { type Inks, Shots } from './shots.ts';

const CRAFT: Craft = {
  place: [0, 0, 0],
  velocity: [0, 0, 0],
  turn: [1, 0, 0, 0],
  rates: [0, 0, 0],
  gear: 0,
  doors: 0,
  heat: 0,
  overheated: false,
  aim: null,
  aimTicks: 0,
  lock: null,
  gunWait: 0,
  nextGun: 'left',
  rack: 4,
  thrust: 'none',
  jets: [],
  beam: 0,
  speed: 0,
};
const INKS: Inks = {
  bolt: [
    [255, 0, 0],
    [128, 0, 0],
  ],
  beam: [
    [0, 255, 255],
    [0, 128, 128],
  ],
  smoke: [
    [90, 90, 90],
    [40, 40, 40],
  ],
};
const TICK = 1 / 60;

test("a gun's flash starts as its wait starts again, on the side that fired", () => {
  const shots = new Shots();
  shots.ticked(CRAFT, [], [], TICK);
  assert.equal(shots.showing(0).fired.left, Infinity);
  shots.ticked({ ...CRAFT, gunWait: 7, nextGun: 'right' }, [], [], TICK);
  assert.equal(shots.showing(0).fired.left, 0);
  shots.ticked({ ...CRAFT, gunWait: 6, nextGun: 'right' }, [], [], TICK);
  assert.ok(Math.abs(shots.showing(0).fired.left - TICK) < 1e-12);
  assert.equal(shots.showing(0).fired.right, Infinity);
});

test('a jet counts the time it has fired from its first tick, then the time since it stopped until it fires again', () => {
  const shots = new Shots();
  const firing: Craft = { ...CRAFT, jets: ['nose_left'] };
  shots.ticked(firing, [], [], TICK);
  assert.equal(shots.showing(0).jetSeconds.get('nose_left'), 0);
  shots.ticked(firing, [], [], TICK);
  assert.ok(Math.abs((shots.showing(0).jetSeconds.get('nose_left') ?? 0) - TICK) < 1e-12);
  shots.ticked(CRAFT, [], [], TICK);
  assert.equal(shots.showing(0).jetSeconds.has('nose_left'), false);
  assert.equal(shots.showing(0).jetsOut.get('nose_left'), 0);
  shots.ticked(CRAFT, [], [], TICK);
  assert.ok(Math.abs((shots.showing(0).jetsOut.get('nose_left') ?? 0) - TICK) < 1e-12);
  shots.ticked(firing, [], [], TICK);
  assert.equal(shots.showing(0).jetsOut.has('nose_left'), false);
});

test("a missile's trail follows it tick to tick, and a missile far from any trail starts its own", () => {
  const shots = new Shots();
  const chase = new Chase(12, 10, [1, 0, 0, 0]);
  chase.follow([0, 0, 0], [1, 0, 0, 0], TICK, 480, 270);
  const missile = (y: number): Missile => ({ place: [0, y, 0], velocity: [0, 120, 0], lock: null });
  for (const y of [10, 12, 14]) shots.ticked(CRAFT, [missile(y)], [], TICK);
  const flat = new Flat();
  // Drawn a share of a tick on, as the testspace draws it between ticks: the trail runs on to it.
  const world = { craft: CRAFT, bolts: [], missiles: [missile(15)], drones: [] };
  shots.draw(flat, [], chase, null, world, INKS);
  assert.equal(flat.lines.count, 6, 'two segments of trail, and on to the missile');
  shots.ticked(CRAFT, [missile(16), missile(100)], [], TICK);
  const again = new Flat();
  shots.draw(again, [], chase, null, { ...world, missiles: [missile(17), missile(101)] }, INKS);
  assert.equal(again.lines.count, 10, 'the old trail one longer, the new one a point; each on to its missile');
});

test('a bolt draws as two lines, bright at its head, and the beam as a band from the lens', () => {
  const shots = new Shots();
  const chase = new Chase(12, 10, [1, 0, 0, 0]);
  chase.follow([0, 0, 0], [1, 0, 0, 0], TICK, 480, 270);
  const flat = new Flat();
  const bolt = { place: [0, 40, 0] as const, velocity: [0, 190, 0] as const };
  const craft = { ...CRAFT, beam: 100 };
  shots.draw(flat, [], chase, null, { craft, bolts: [bolt], missiles: [], drones: [] }, INKS);
  const lines = flat.lines.take();
  assert.deepEqual(
    [...lines.slice(3, 6)].map((part) => Math.round(part * 255)),
    [255, 0, 0],
  );
  assert.equal(lines.length / 6, 6, "the bolt's two lines and the beam's core");
  assert.equal(flat.triangles.count, 6, "the beam's band");
});
