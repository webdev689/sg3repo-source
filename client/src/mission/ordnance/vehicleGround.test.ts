import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VehicleState } from '../../rules/vehicles.ts';
import { falling } from '../vehicles/rounds.ts';
import type { Brush, V } from './kit.ts';
import { Ruts } from './ruts.ts';

function ground() {
  const marks: { at: V; alpha: number }[] = [];
  const haze: V[] = [];
  const brush = {
    depth: () => 10,
    quad: (at: V, _side: V, _half: V, _ink: V, alpha: number) => marks.push({ at, alpha }),
    haze: (at: V) => haze.push(at),
    shard: () => {},
  } as unknown as Brush;
  return { marks, haze, ruts: new Ruts(brush, () => 0) };
}

function trace(frame: 'panther' | 'meerkat', down: number, yawRate = 0, airborne = false) {
  const { marks, ruts, haze } = ground();
  const base = falling({ frame, side: null }, [0, 0, 0], 0, 0);
  const speed = yawRate ? 0 : 6;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const car = {
      ...base,
      speed,
      yawRate,
      yaw: yawRate * t,
      z: -t * speed,
      wrecked: null,
      roam: {
        springs: Array(frame === 'panther' ? 4 : 10).fill(0),
        contact: airborne ? 0 : 1,
        down,
        sides: [0, 0, 0, 0],
        rough: 1,
        felt: [4, 0],
      },
    } as unknown as VehicleState;
    ruts.drive([car], t, 1 / 60);
  }
  ruts.draw(1);
  return { marks, haze };
}

test('a Meerkat pivot scuffs both tracks in place, with full-strength prints at opposite corners', () => {
  const { marks, haze } = trace('meerkat', 1023, 1);
  assert.ok(marks.length > 16 && haze.length > 0);
  // In the first short arc, the left belt travels forward and the right belt runs backwards.
  const first = marks.slice(0, 4).filter((m) => m.alpha > 0.47);
  assert.equal(first.length, 2);
  assert.ok(first.every(({ at: [x, , z] }) => x * z < 0));
});
test('only wheels touching the ground leave marks, even with the hull level', () => {
  for (const [frame, left, all] of [
    ['panther', 5, 15],
    ['meerkat', 341, 1023],
  ] as const) {
    const run = trace(frame, left);
    assert.ok(run.marks.length > 10 && run.marks.every(({ at }) => at[0] < 0));
    assert.equal(trace(frame, all).marks.length, 2 * run.marks.length);
    assert.deepEqual(trace(frame, 0), { marks: [], haze: [] });
    assert.deepEqual(trace(frame, all, 0, true), { marks: [], haze: [] });
  }
});

test('a landing hits the actual contact patch, including a middle road wheel on a bank', () => {
  const { ruts, haze } = ground();
  const base = falling({ frame: 'meerkat', side: null }, [8, 0, 6], Math.PI / 2, 0);
  const car = { ...base, yaw: Math.PI / 2, roam: { down: 1 << 4 } } as unknown as VehicleState;
  ruts.land(car, [8, 0, 6], 0, 8, true);
  ruts.draw(0);
  assert.equal(haze.length, 1);
  const [x, , z] = haze[0]!;
  assert.ok(Math.abs(x - 8) < 1e-8 && Math.abs(z - (6 - 0.86 * 1.8)) < 1e-8);
});

test('a Meerkat riding a ridge leaves one continuous print per supported belt, even with both ends up', () => {
  const middle = trace('meerkat', (1 << 4) | (1 << 5));
  const full = trace('meerkat', 1023);
  assert.equal(middle.marks.length, full.marks.length);
  assert.ok(middle.marks.length > 0);
  assert.ok(middle.marks.every(({ at }) => at[2] < 0 && at[2] > -6));
  assert.equal(trace('meerkat', 1 << 4).marks.length * 2, full.marks.length);
});

test('a Panther landing on one rear tyre puts its puff behind the hull', () => {
  const { ruts, haze } = ground();
  const base = falling({ frame: 'panther', side: null }, [0, 0, 0], 0, 0);
  ruts.land({ ...base, yaw: 0, roam: { down: 1 << 2 } } as unknown as VehicleState, [0, 0, 0], 0, 9, true);
  ruts.draw(0);
  assert.equal(haze.length, 1);
  assert.ok(haze[0]![2] > 1.69);
});

test('a new support point or a reused vehicle id cannot draw a stripe between contacts', () => {
  const { ruts, marks } = ground();
  const base = falling({ frame: 'meerkat', side: null }, [0, 0, 0], 0, 0);
  const at = (down: number, z: number) =>
    ({
      ...base,
      z,
      speed: 9,
      roam: { down, contact: 0.1, springs: Array(10).fill(0), rough: 1, sides: [0, 0, 0, 0] },
    }) as unknown as VehicleState;
  ruts.drive([at(1 << 6, 0)], 0.1, 0.1);
  ruts.drive([at(1 << 4, -0.35)], 0.2, 0.1);
  ruts.drive([], 0.25, 0.05);
  ruts.drive([at(1 << 4, -0.9)], 0.3, 0.05);
  ruts.draw(0.3);
  assert.equal(marks.length, 0);
  ruts.drive([at(1 << 4, -1.35)], 0.35, 0.05);
  ruts.draw(0.35);
  assert.equal(marks.length, 1);
});

test('a delayed frame still uses the contact mask from the landing tick', async (t) => {
  const { Cards } = await import('../render/strikeLayer.ts');
  const { SCAR_SIDE, STRIKE_FLOATS } = await import('../render/strikeGround.ts');
  const { Strikes, trackOrdnance } = await import('./strikes.ts');
  const cards = (n: number) => new Cards(n, 40);
  const layer = {
    view: { eye: [0, 2, 0], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, -1], pixel: 0.002 },
    shards: cards(16),
    dust: cards(16),
    flames: cards(11),
    sky: cards(17),
    jet: Object.assign(cards(11), { behind: 0 }),
    uniform: new Float32Array(STRIKE_FLOATS),
    scars: new Float32Array(SCAR_SIDE * SCAR_SIDE * 2),
    scarred: () => undefined,
    vessel: () => undefined,
    air: new Float32Array(24),
    shown: false,
  } as unknown as ConstructorParameters<typeof Strikes>[0];
  const strikes = new Strikes(layer);
  const landing = t.mock.method(strikes.moments.ruts, 'land');
  const base = falling({ frame: 'panther', side: null }, [0, 0, -8], 0.7, 0);
  const first = { ...base, roam: { down: 4 } } as unknown as VehicleState;
  trackOrdnance(
    [
      {
        kind: 'ordnance',
        vehicle: first.id,
        what: 'landed',
        born: 1,
        x: 0,
        y: 0,
        z: -8,
        dx: 0,
        dy: 1,
        dz: 0,
        size: 8,
        on: 'soil',
      },
    ],
    { works: [], vehicles: [first] },
  );
  const run = {
    t: 1.1,
    p: { x: 0, y: 1.7, z: 0, yaw: 0 },
    works: [],
    host: [],
    vehicles: [{ ...base, yaw: 0 }],
    ammo: {},
    launched: [],
    grenades: [],
    company: { seat: 0 },
  };
  const g = new Proxy({}, { get: () => () => ({ x: 0, y: 0, depth: 1, k: 1 }) });
  strikes.draw({
    g,
    run,
    field: { solids: [] },
    comfort: { steady: true, shake: 0 },
    soil: () => 0,
    beacon: () => undefined,
    body: () => ({ y: 0, tall: 1, high: 1, wide: 1 }),
  } as unknown as Parameters<typeof strikes.draw>[0]);
  assert.equal(landing.mock.calls.length, 1);
  const contact = landing.mock.calls[0]!.arguments[0];
  assert.equal(contact.roam?.down, 4);
  assert.equal(contact.yaw, 0.7);
});
