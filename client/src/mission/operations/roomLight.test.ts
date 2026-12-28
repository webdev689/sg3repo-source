import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Colour, G } from '../render/g.ts';
import { colony } from './colony.ts';
import { hash } from './facades.ts';
import { drawFloors } from './roomArt.ts';
import { roomLight } from './roomLight.ts';
import { glazed, lamp, siteKit } from './siteKit.ts';
import type { Floor } from './storeys.ts';

const floor: Floor = {
  room: { w: 8, d: 7, z: 0, height: 3, seed: 1, use: 'home', door: 0, dock: false, fittings: [] },
  open: false,
  walls: [],
  windows: [],
  base: 1,
  slab: [[0, 0, 7, 6, 4, 4.24]],
  guards: [[0, 0, 0.35, 0.35, 0, 2.2]],
};

test('the floor batch derives bounced light only from lamps on surviving ceiling plates', () => {
  const draw = (seed: number, slab = floor.slab) => {
    const boxes: Parameters<G['box']>[] = [];
    const g: Pick<G, 'box' | 'quad'> = {
      box(...args) {
        boxes.push(args);
      },
      quad() {},
    };
    const c = colony(siteKit(g as G, 0, 0, 0, 0, 1), 'storm');
    drawFloors(c, [{ ...floor, room: { ...floor.room, seed }, slab }], true);
    const guard = boxes.find(([, y, , w]) => w === 0.35 && Math.abs(y - 2.1) < 0.01);
    assert.ok(guard);
    return { boxes, ink: guard[6] as number };
  };
  let on = 1,
    off = 1;
  while (hash(on, 570, 0, 0) <= 0.12) on++;
  while (hash(off, 570, 0, 0) > 0.12) off++;
  const live = draw(on),
    lost = draw(on, []),
    dead = draw(off);
  assert.ok(live.boxes.some((b) => b[4] === 0.035 && b[6] === lamp));
  assert.ok(!dead.boxes.some((b) => b[4] === 0.035 && b[6] === lamp));
  assert.equal(live.boxes.length, dead.boxes.length);
  assert.equal(dead.ink, lost.ink);
  assert.ok(live.ink > dead.ink);
});

test('sill bounce stays local, cove shade follows the wall and tagged materials keep their finish', () => {
  const glass: Colour = glazed(0x323232);
  const base = 0x444444;
  const { paint } = roomLight({ ...floor, windows: [{ x: 0, z: 3.34, side: 1, width: 2, sill: 1, head: 2.5 }] });
  const sky = paint(0, 1.6, 3.34, base) as number;
  assert.ok((sky & 255) > sky >>> 16);
  assert.equal(paint(0, 1.6, -2, base), base);
  assert.ok(paint(3.68, 0.1, 0, base) < paint(0, 0.1, 0, base));
  assert.equal(paint(0, 1.6, 3.34, glass), glass);
  assert.equal(paint(0, 1.6, 3.34, lamp), lamp);
});
