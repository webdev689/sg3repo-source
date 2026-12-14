import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOCK_TICKS } from '../../../generated/messages/ts/flightLayout.ts';
import type { Craft, Drone } from '../rules/flight.ts';
import { Chase } from './chase.ts';
import { Flat } from './flat.ts';
import { drawReadout, type ReadoutInks } from './readout.ts';

const CRAFT: Craft = {
  place: [0, 0, 0],
  velocity: [0, 40, 0],
  turn: [1, 0, 0, 0],
  rates: [0, 0, 0],
  gear: 1,
  doors: 0,
  heat: 0.5,
  overheated: false,
  aim: null,
  aimTicks: 0,
  lock: null,
  gunWait: 0,
  nextGun: 'left',
  rack: 3,
  thrust: 'low',
  jets: [],
  beam: 0,
  speed: 40,
};
const INKS: ReadoutInks = { aim: [1, 0, 0], drone: [2, 0, 0], locked: [3, 0, 0], lit: [4, 0, 0], dim: [5, 0, 0] };
const SMALL = { width: 480, height: 270, scale: 2 };

const inks = (values: Float32Array) => {
  const seen: number[] = [];
  for (let red = 3; red < values.length; red += 6) seen.push(Math.round((values[red] ?? 0) * 255));
  return seen;
};
/** Half the width the lines of one ink span, view pixels. */
const spread = (values: Float32Array, ink: number) => {
  const across: number[] = [];
  for (let vertex = 0; vertex < values.length; vertex += 6)
    if (Math.round((values[vertex + 3] ?? 0) * 255) === ink) across.push(values[vertex] ?? 0);
  return (Math.max(...across) - Math.min(...across)) / 2;
};
const chased = () => {
  const chase = new Chase(12, 10, [1, 0, 0, 0]);
  chase.follow([0, 0, 0], [1, 0, 0, 0], 1 / 60, SMALL.width, SMALL.height);
  return chase;
};

test('the readout rings the aim ahead, brackets the drones up in front, the homed one in the lock colour', () => {
  const chase = chased();
  const drones: Drone[] = [
    { place: [0, 140, 0], hp: 10, live: true },
    { place: [20, 200, 0], hp: 10, live: true },
    { place: [0, 160, 0], hp: 0, live: false },
    { place: [0, -200, 0], hp: 10, live: true },
  ];
  const flat = new Flat();
  drawReadout(flat, chase, SMALL, CRAFT, drones, [{ place: [0, 50, 0], velocity: [0, 1, 0], lock: 1 }], INKS);
  const lines = inks(flat.lines.take());
  assert.equal(lines.filter((ink) => ink === 1).length, 24, "the ring's twelve lines");
  assert.equal(lines.filter((ink) => ink === 2).length, 16, "one drone's four corners of two lines");
  assert.equal(lines.filter((ink) => ink === 3).length, 20, "the homed drone's, and its cross");
  const boxes = inks(flat.triangles.take());
  assert.equal(boxes.length, (2 * 2 + 4 + 1) * 6, 'two bars of two boxes, the rack and the gear');
  assert.equal(boxes.filter((ink) => ink === 4).length, (2 + 3 + 1) * 6, 'the bars filled, three missiles, the gear');
});

test("the aimed drone's bracket closes in as the lock comes, the locked one is crossed, a damaged one shows its strength", () => {
  const chase = chased();
  const drones: Drone[] = [{ place: [0, 140, 0], hp: 5, live: true }];
  const drawn = (craft: Craft) => {
    const flat = new Flat();
    drawReadout(flat, chase, SMALL, craft, drones, [], INKS);
    return flat;
  };
  const plain = spread(drawn(CRAFT).lines.take(), 2);
  assert.equal(spread(drawn({ ...CRAFT, aim: 0, aimTicks: 0 }).lines.take(), 2), plain * 3);
  assert.equal(spread(drawn({ ...CRAFT, aim: 0, aimTicks: LOCK_TICKS }).lines.take(), 2), plain);
  const locked = drawn({ ...CRAFT, aim: 0, aimTicks: LOCK_TICKS, lock: 0 });
  assert.equal(inks(locked.lines.take()).filter((ink) => ink === 3).length, 20);
  const boxes = inks(locked.triangles.take());
  assert.equal(boxes.filter((ink) => ink === 3).length, 6, "the strength's share, in the lock's colour");
  assert.equal(boxes.filter((ink) => ink === 5).length, (2 + 1 + 1) * 6, 'the bars, a missile gone, and the strength');
});
