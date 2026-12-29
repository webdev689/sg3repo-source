import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { C } from '../arms/painter.ts';
import { type Frame, setFrame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The world loads its atlases in a browser. Only the sight's own canvas is observed below.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Crew={},Keel={},Raum={},Wreck={},Hostiles={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
const { ballisticSight } = await import('./gunSight.ts');
const { beltOf, breechAt, rangeFrom } = await import('./rideHud.ts');

test('the Mastiff warns at one fifth of the belt and keeps the last round visible', () => {
  for (const all of [240, 360]) {
    const limit = all / 5;
    assert.equal(beltOf([all, all]).bars, 10);
    assert.equal(beltOf([limit + 1, all]).label, 'BELT');
    assert.deepEqual(beltOf([limit, all]), { label: 'LOW', low: true, tone: C.gold, bars: 2 });
    assert.equal(beltOf([1, all]).bars, 1);
    assert.deepEqual(beltOf([0, all]), { label: 'EMPTY', low: false, tone: C.warn, bars: 0 });
  }
});

test('the sight gives a heat lock priority over low ammo and always reports an empty belt', () => {
  const lines: string[] = [];
  const skip = () => undefined;
  const ctx = {
    save: skip,
    restore: skip,
    fillRect: skip,
    beginPath: skip,
    moveTo: skip,
    lineTo: skip,
    stroke: skip,
    arc: skip,
    fillText: (line: string) => lines.push(line),
  };
  const g = { cam: { x: 0, y: 0, z: 0 }, project: () => ({ x: 384, y: 216, depth: 60 }) };
  setFrame({ ctx, g, run: { p: { yaw: 0, pitch: 0 } }, screen: REF_SCREEN } as unknown as Frame);
  const read = (left: number, locked = false, frame = 'mastiff') => {
    const car = {
      frame,
      turret: { locked, heat: locked ? 1 : 0.25 },
      roam: { arms: frame === 'mastiff' ? 'machine' : 'auto' },
    };
    const seat = { rounds: [left, 240] };
    ballisticSight(...([car, seat] as unknown as Parameters<typeof ballisticSight>));
    return lines.splice(0).filter((line) => line !== '--');
  };
  assert.deepEqual(read(49), []);
  assert.deepEqual(read(48), ['LOW AMMO']);
  assert.deepEqual(read(1, true), ['OVERHEATED']);
  assert.deepEqual(read(0, true), ['NO AMMO']);
  assert.deepEqual(read(48, false, 'meerkat'), []);
});

test('each gun has the matching aiming mark and the range uses the actual impact', async () => {
  const { reticleFor, sightRange } = await import('./gunSight.ts');
  assert.equal(reticleFor('machine'), 'cross');
  for (const [walk, tank, kind] of [
    ['repeater', 'auto', 'fork'],
    ['siege', 'cannon', 'shell'],
    ['salvo', 'launcher', 'arc'],
  ] as const) {
    assert.equal(reticleFor(walk), kind);
    assert.equal(reticleFor(tank), kind);
  }
  const car = { x: 3, z: 4 };
  const target = [33, 8, 44] as const;
  assert.equal(sightRange(car, { target }), undefined);
  assert.deepEqual(sightRange(car, { target, falls: [33, -4, 44] }), { metres: 50, short: false });
  assert.deepEqual(sightRange(car, { target, falls: [6, 5, 8] }), { metres: 5, short: true });
});

test('large sight corrections stay on the actual impact until it leaves the glass', async () => {
  const { impactOnGlass } = await import('./gunSight.ts');
  for (const [w, h] of [
    [768, 432],
    [932, 432],
    [768, 576],
    [1280, 432],
  ] as const) {
    assert.ok(impactOnGlass(w / 2 + 190, h / 2 + 90, 18, w, h, 0));
    assert.ok(!impactOnGlass(w / 2, h / 2, -4, w, h, 0));
    assert.ok(!impactOnGlass(w / 2, h - 55, 22, w, h, 0));
    assert.ok(impactOnGlass(w / 2, h - 55, 22, w, h, 1));
    assert.ok(!impactOnGlass(w + 10, h / 2, 18, w, h, 1));
  }
});

test('both exterior crosshairs follow the projected sight while the impact stays on the room prediction', async () => {
  const { crosshair } = await import('./rideHud.ts');
  const dots: number[][] = [];
  const rings: number[][] = [];
  const noop = () => undefined;
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    fillText: noop,
    arc: (x: number, y: number) => rings.push([x, y]),
    fillRect: (x: number, y: number, w: number) => {
      if (w === 2) dots.push([x + 1, y + 1]);
    },
    translate: (x: number, y: number) => dots.push([x, y]),
  };
  const focus = [1, 2, 3];
  const falls = [4, 5, 6];
  const g = {
    cam: { x: 0, y: 0, z: 0, focus },
    project: (x: number) => ({
      x: x === 1 ? 381 : x === 4 ? 340 : 384,
      y: x === 1 ? 247 : x === 4 ? 281 : 216,
      depth: 60,
    }),
  };
  setFrame({
    ctx,
    g,
    prefs: { steady: true },
    run: { p: { yaw: 0, pitch: 0 } },
    screen: REF_SCREEN,
  } as unknown as Frame);
  const car = { x: 0, z: 0, turret: { heat: 0 }, frame: 'mastiff' };
  const seat = { target: focus, falls, close: 0 };
  for (const sight of [crosshair, ballisticSight]) {
    dots.length = rings.length = 0;
    sight(...([car, seat] as unknown as Parameters<typeof ballisticSight>));
    assert.deepEqual(dots[0], [381, 247]);
    assert.deepEqual(rings[0], [340, 281]);
  }
});

test('the Meerkat diamond follows its rotating joint on a bank and range stays relative to the hull', () => {
  const at = (yaw: number, pitch = 0, roll = 0) =>
    breechAt({ x: 0, y: 0, z: 0, yaw: 0, pitch, roll, turret: { yaw } } as Parameters<typeof breechAt>[0]);
  const [x, y, z] = at(0);
  assert.ok(Math.hypot(x, y - 2.7, z + 0.648) < 1e-6);
  const side = at(Math.PI / 2);
  assert.ok(Math.hypot(side[0] - 1.044, side[1] - 2.7, side[2] - 0.396) < 1e-6);
  const leaned = at(Math.PI / 2, 0.16, -0.19);
  assert.ok(Math.abs(leaned[0] - side[0]) > 0.2);
  assert.ok(Math.abs(leaned[2] - side[2]) > 0.2);
  assert.ok(Math.abs(Math.hypot(...side) - Math.hypot(...leaned)) < 1e-6);
  assert.equal(rangeFrom({ x: 5, z: -8 }, { x: 2, z: -4 }), 5);
});
