import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { RoamState, VehicleState } from '../../rules/vehicles.ts';
import { C } from '../arms/painter.ts';
import type { Mount } from '../mount.ts';
import type { Camera } from '../render/g.ts';
import { basis, project } from '../render/geometry.ts';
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
const { feedback } = await import('./feedback.ts');
const { beltOf, breechAt, rangeFrom, vehicleSight } = await import('./rideHud.ts');
const { falling } = await import('../vehicles/rounds.ts');

const seat: Mount = {
  id: 0,
  boom: [0, 0, 3, 0],
  close: 0,
  marked: null,
  target: [0, 0, -60],
  tilt: [-0.52, 0.8],
  rounds: [240, 240],
};
const hull = (frame: VehicleState['frame']) => falling({ frame, side: null }, [0, 0, 0], 0, 0);

// Apply canvas translations before checking the dot, hit cross, heat arcs and warnings.
function record(outside = false, hitMarkers = true) {
  let x = 0,
    y = 0;
  const stack: [number, number][] = [];
  const dots: number[][] = [];
  const strokes: number[][] = [];
  const arcs: number[][] = [];
  const labels: [string, number, number][] = [];
  const point = (a: number, b: number) => strokes.push([x + a, y + b]);
  const ctx = {
    save: () => stack.push([x, y]),
    restore() {
      [x, y] = stack.pop()!;
    },
    translate(a: number, b: number) {
      x += a;
      y += b;
    },
    beginPath() {},
    closePath() {},
    rotate() {},
    stroke() {},
    fill() {},
    moveTo: point,
    lineTo: point,
    arc: (a: number, b: number, radius: number) => arcs.push([x + a, y + b, radius]),
    fillRect(a: number, b: number, w: number, h: number) {
      if (w === 2 && h === 2) dots.push([x + a + 1, y + b + 1]);
    },
    fillText: (label: string, a: number, b: number) => labels.push([label, x + a, y + b]),
  };
  const cam: Camera = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: Math.PI / 2 };
  if (outside) cam.focus = [-3, -31, -216];
  else cam.gunner = seat.id;
  const g = { cam, project: (a: number, b: number, c: number) => project(cam, basis(cam), a, b, c) };
  const run = {
    step: 'operation',
    p: { x: 0, z: 0, hp: 100, yaw: 0, pitch: 0 },
    ride: seat,
    host: [],
    ramps: [],
    aim: 0,
    hit: 1,
    hitKind: 'hit',
    hurt: 0,
    from: 0,
    dead: false,
  };
  const screen = { ...REF_SCREEN, safe: [0, 42, 21, 38] };
  setFrame({ ctx, g, run, prefs: { steady: true, hitMarkers }, profile: {}, screen } as unknown as Frame);
  function read() {
    assert.deepEqual(stack, []);
    return { dots: dots.splice(0), strokes: strokes.splice(0), arcs: arcs.splice(0), labels: labels.splice(0) };
  }
  return { read, run };
}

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
  const pen = record();
  const read = (left: number, locked = false, frame: VehicleState['frame'] = 'mastiff') => {
    const car = hull(frame);
    const turret = { ...car.turret, locked, heat: locked ? 1 : 0.25 };
    vehicleSight({ ...car, turret }, { ...seat, rounds: [left, 240] });
    return pen.read().labels.map(([label]) => label);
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

test('moving the barrel never adds a second mark or shifts the range, even off screen and under zoom', () => {
  for (const outside of [false, true]) {
    const { read } = record(outside);
    for (const frame of ['panther', 'meerkat', 'mastiff'] as const) {
      const car = hull(frame);
      for (const close of [0, 1]) {
        const draw = (yaw: number) => {
          const turret = { ...car.turret, yaw };
          const falls = [60 * Math.sin(yaw), 0, -60 * Math.cos(yaw)] as const;
          vehicleSight({ ...car, turret }, { ...seat, close, falls });
          return read();
        };
        const aligned = draw(0);
        assert.deepEqual(aligned.dots, [outside ? [381, 247] : [384, 216]]);
        assert.deepEqual(aligned.arcs, []);
        assert.ok(aligned.strokes.length > 0);
        for (const yaw of [0.2, -0.3, 1.4, Math.PI]) assert.deepEqual(draw(yaw), aligned);
        // The chase supplies a predicted impact. Field Panthers may omit it.
        if (frame === 'panther') {
          vehicleSight({ ...car, turret: { ...car.turret, yaw: 1 } }, { ...seat, close });
          assert.deepEqual(read(), aligned);
        } else {
          assert.ok(aligned.labels.some(([label]) => label === '60 M'));
        }
      }
    }
  }
});

test('roof heat and walker cooldown stay on the sight when the barrel swings away', () => {
  const { read } = record(true);
  for (const frame of ['panther', 'mastiff'] as const) {
    const car = hull(frame);
    const turret = { ...car.turret, yaw: 1.2, locked: true, heat: 1 };
    vehicleSight({ ...car, turret }, { ...seat, falls: [60, 0, 0] });
    const hot = read();
    assert.deepEqual(hot.dots, [[381, 247]]);
    assert.deepEqual(hot.arcs, [
      [381, 247, 31],
      [381, 247, 31],
    ]);
    assert.deepEqual(hot.labels.at(-1), ['OVERHEATED', 381, 218]);
  }
});

test('short rounds keep their range and warning until a load or empty magazine takes priority', () => {
  const { read } = record(true);
  const car = hull('meerkat');
  const short = { ...seat, falls: [0, 0, -12] as const };
  const loading = { ...car, turret: { ...car.turret, wait: 1.2 } };
  vehicleSight(car, short);
  assert.deepEqual(read().labels, [
    ['12 M', 417, 250.5],
    ['SHORT', 381, 218],
  ]);
  vehicleSight(loading, short);
  assert.deepEqual(read().labels.at(-1), ['LOAD 1.2 S', 381, 218]);
  vehicleSight(loading, { ...short, rounds: [0, 20] });
  assert.deepEqual(read().labels.at(-1), ['NO AMMO', 381, 218]);
  vehicleSight(car, seat);
  assert.deepEqual(read().labels, []);
});

test('outgoing hits follow the projected sight while incoming damage stays centred', () => {
  for (const frame of ['panther', 'meerkat', 'mastiff'] as const) {
    const { read, run } = record(true);
    const aim = vehicleSight(hull(frame), seat);
    assert.deepEqual(read().dots, [[381, 247]]);
    feedback(aim);
    const hit = read();
    assert.equal(hit.strokes.length, 8);
    assert.deepEqual(hit.strokes[0], [374, 240]);
    run.hurt = 1;
    feedback(aim);
    assert.deepEqual(read().arcs[0], [384, 216, 45]);
  }
  const { read } = record(true, false);
  const aim = vehicleSight(hull('panther'), seat);
  read();
  feedback(aim);
  assert.deepEqual(read().strokes, []);
});

test('a disabled vehicle or supply rack has no gun sight or residual hit cross', () => {
  const { read, run } = record(true);
  const car = hull('panther');
  const inactive = (vehicle: VehicleState) => {
    const aim = vehicleSight(vehicle, seat);
    assert.equal(aim, null);
    feedback(aim);
    assert.deepEqual(read(), { dots: [], strokes: [], arcs: [], labels: [] });
  };
  inactive({ ...car, arms: 'rack' });
  inactive({ ...car, hp: 0 });
  inactive({ ...car, wrecked: 0 });
  inactive({ ...car, roam: { tumbles: true } as RoamState });
  inactive({ ...car, roam: { tipped: true } as RoamState });
  run.dead = true;
  inactive(car);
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
