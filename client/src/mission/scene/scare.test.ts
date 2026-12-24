import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import type { Host, Step } from '../run.ts';
import { firstContact } from './contactHud.ts';
import { contactScene, contactVisible, entryPose } from './scare.ts';

// Capture world geometry and lighting. No DOM, GPU, or atlas decoding is
// required to test placement, chronology and repeatability of the scene.
class Canvas {
  width: number;
  height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  readonly getContext = (kind: '2d') => {
    assert.equal(kind, '2d');
    return { fillRect: () => undefined };
  };
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

function draw(age: number, steady = false, step: Step = 'breach', host: Host[] = []) {
  const skin: Point[] = [],
    covers: Point[] = [],
    plumes: Point[] = [],
    lights: Point[] = [];
  let fractures = 0;
  const g: G = {
    cast() {},
    contact() {},
    cam: { x: 0, y: 1.6, z: -5.8, yaw: 0, pitch: 0 },
    cache(_key, paint) {
      paint();
    },
    box(x, y, z, w, h, d) {
      if (w === 0.091 && h === 1.36 && d === 0.058) covers.push([x, y, z]);
    },
    tile(tex, a, b, c, d) {
      if (tex.width === 180 && tex.height === 246) skin.push(a, b, c, d);
    },
    tri() {
      fractures++;
    },
    sprite(tex, x, y, z) {
      // Only particles use this batch. Actors are drawn by the live host loop.
      assert.equal(tex.width, 48);
      plumes.push([x, y, z]);
    },
    light(x, y, z) {
      lights.push([x, y, z]);
    },
    rod() {},
    quad() {},
    glow() {},
    model() {},
    dirty() {},
    begin() {},
    end() {},
    project() {
      throw Error('The breach never needs the screen plane');
    },
  };
  contactScene(g, { step, age, host }, steady);
  return { skin, covers, lights, fractures, plumes };
}

test('the rail passes, the seal holds through a long search and both grilles break in order', () => {
  assert.equal(draw(2, false, 'descent').skin.length, 0);
  const start = draw(0);
  assert.ok(start.skin.length > 0);
  assert.deepEqual(draw(112, false, 'search'), start);
  const west = draw(3.8);
  assert.ok(west.covers[0]![1] < 0.1);
  assert.ok(west.covers[1]![1] > 1.6);
  const both = draw(5.3);
  assert.ok(both.covers.every((point) => point[1] < 0.1));
  assert.deepEqual(draw(20, false, 'survivors').covers, both.covers);
});

test('each blow dents the moving plate, cracks remain until it clears and steady mode removes flashes', () => {
  let fractures = 0;
  for (const at of [5.55, 6.25, 6.58, 8.05, 8.63]) {
    const impact = draw(at + 0.046);
    assert.ok(impact.fractures > fractures);
    fractures = impact.fractures;
    assert.ok(impact.skin.some((p) => p[2] > -15.61));
    assert.ok(impact.lights.length && impact.plumes.length);
    const steady = draw(at + 0.046, true);
    assert.equal(steady.lights.length, 0);
    assert.equal(steady.fractures, impact.fractures);
    assert.deepEqual(impact, draw(at + 0.046));
  }
  const gap = draw(9.41).skin;
  assert.ok(gap.length > 0 && gap.every((point) => Math.abs(point[0]) > 1.38));
  assert.equal(draw(9.62).skin.length, 0);
  assert.equal(draw(9.62, true).skin.length, 0);
  assert.equal(draw(40).plumes.length, 0);
});

const scout = {
  contact: 'scout',
  id: 1,
  t: 2.64,
  x: -2.57,
  z: -12,
  hp: 2,
  age: 0,
  hurt: 0,
  status: 'idle',
  lift: 1.17,
} as Host;
test('the scout opens its own grille, stays within its collision radius and can die in flight', () => {
  const covers = draw(2.64, false, 'search', [scout]).covers;
  assert.ok(covers[0]![1] > 2);
  assert.equal(covers[1]![1], 1.72);
  const climb = entryPose({ ...scout, lift: 1.45 }, 0);
  assert.ok(climb.dir < 0 && climb.x < scout.x && scout.x - climb.x < 0.49);
  assert.equal(climb.act, 'walk');
  assert.equal(contactVisible({ contact: 'vent', t: -0.001 }), false);
  const jump = { ...scout, contact: 'vent' as const, t: 0.16 };
  assert.ok(entryPose(jump, 0).dir > 0);
  assert.equal(entryPose({ ...jump, hp: 0, status: 'death' }, 0).act, 'death');
});

test('only the reserved rush appears behind the tear, and the catch never supersedes gun hits or a real swing', () => {
  const husk = { ...scout, kind: 'husk' as const, contact: 'rush' as const, t: -0.27 };
  assert.equal(contactVisible({ ...husk, t: -0.43 }), false);
  assert.equal(contactVisible(husk), true);
  assert.equal(contactVisible({ t: -0.27 }), false);
  assert.equal(entryPose(husk, 0).act, 'idle');
  const trip = { ...husk, t: 0.48, stumble: 0.99 };
  assert.equal(entryPose({ ...trip, stumble: 0 }, 0).act, 'walk');
  assert.ok(entryPose(trip, 0).age > 0.45);
  assert.equal(entryPose({ ...trip, hurt: 0.08 }, 0).act, 'hit');
  assert.equal(entryPose({ ...trip, status: 'attack', age: 0.15 }, 0).age, 0.15);
});

test('the shutter takes priority on both displays, then hands the route back to the player', () => {
  const title = (age: number, contactClosed = true) =>
    firstContact({ step: 'breach', age, contactClosed, sites: [] })?.[1];
  assert.equal(title(0.6), 'Scraping in the ducts');
  assert.equal(title(3.1), 'Watch both vents');
  assert.equal(title(5.6), 'Pounding behind the door');
  assert.equal(title(9.21), 'Stand clear');
  assert.equal(title(9.7, false), 'Repel the Husks');
  assert.equal(title(13.28, false), undefined);
});
