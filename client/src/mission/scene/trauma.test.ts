import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionEnemy, MissionState } from '../../rules/mission.ts';
import type { Particle } from '../run.ts';
import { Trauma, dryTime, stain, surfaceFor } from './trauma.ts';

const player = { x: 0, z: 0, yaw: 0 } as MissionState['p'];
const target = {
  id: 1,
  kind: 'husk',
  x: 0,
  z: -4,
  t: 1,
  hp: 3,
  full: 5,
  hurt: 0.16,
  age: 0,
  status: 'walk',
} as MissionEnemy;
const trace = { x: -0.18, y: 1.05, z: -4, kind: 'Crimson' as const, impact: true, organic: true, born: 1, beam: false };
const sample = { t: 1, p: player, host: [target], frag: null, trace };

test('a repeated shot reopens the same site, a new region keeps its own scar and death stops the leak', () => {
  const field = new Trauma();
  field.advance(sample);
  field.advance(sample);
  assert.equal(field.spray.length, 1);
  const first = field.spray[0]!;
  assert.equal(first.side, -1);
  assert.equal(first.width, -0.18);
  field.advance({ ...sample, t: 1.11, p: { ...player, yaw: 1 }, host: [{ ...target, x: 1 }] });
  assert.equal(field.drips.length, 1);
  assert.notEqual(field.drips[0]!.x, first.x);
  assert.equal(first.x, -0.18);
  field.advance({ ...sample, t: 1.3, host: [{ ...target, hp: 2 }], trace: { ...trace, born: 1.3 } });
  const reopened = field.wounds.get(1)!;
  assert.equal(reopened.sites.length, 1);
  assert.equal(reopened.pressure, 1.43);
  field.advance({ ...sample, t: 1.6, host: [{ ...target, hp: 1 }], trace: { ...trace, y: 1.5, born: 1.6 } });
  assert.equal(field.wounds.get(1)!.sites.length, 2);
  const down = { ...target, hp: 0 };
  field.advance({ ...sample, t: 1.9, host: [down], trace: { ...trace, born: 1.9 } });
  assert.equal(field.wounds.get(1)!.latest.tier, 2);
  field.advance({ ...sample, t: 4, host: [{ ...down, age: 2.1 }] });
  assert.equal(field.spray.length, 4);
  assert.equal(field.drips.length, 1);
});

test('a deflected shot does not make a wound and a blast moves contacts away from the epicentre', () => {
  const field = new Trauma();
  field.advance({ ...sample, host: [{ ...target, kind: 'bulwark' }], trace: { ...trace, organic: false } });
  assert.equal(field.spray.length, 0);
  const impact = { slot: 3 as const, age: 0, x: -2, z: -4 };
  field.advance({
    ...sample,
    t: 1.3,
    trace: null,
    host: [{ ...target, hp: 0 }],
    support: { impact } as NonNullable<MissionState['support']>,
  });
  assert.equal(field.spray[0]?.yaw, Math.PI / 2);
  assert.equal(field.spray[0]?.tier, 3);
});

test('a wet step leaves three progressively lighter prints on the same boot and dry remains transfer nothing', () => {
  for (const age of [-0.25, 2, dryTime + 1]) {
    const field = new Trauma();
    for (let i = 0; i <= 10; i++) {
      field.advance({
        ...sample,
        t: 30 + i * 0.3,
        trace: null,
        host: [{ ...target, hp: 0, z: -1, age: age + i * 0.3 }],
        p: { ...player, z: -i },
      });
    }
    assert.deepEqual(
      field.prints.map((f) => [f.z, f.strength, f.direction]),
      age === 2
        ? [
            [-1, 0, 4],
            [-3, 1, 4],
            [-5, 2, 4],
          ]
        : [],
    );
  }
});

test('floor deposits persist when particles expire and clear at a room reset', () => {
  const source: Particle[] = [],
    next: Particle[] = [],
    reset: Particle[] = [];
  stain([], source, sample, false);
  stain(source, next, { ...sample, t: 1.02 }, false);
  assert.equal(surfaceFor(next)?.spray.length, 1);
  stain(next, reset, { ...sample, t: 1.03, host: [], trace: null }, true);
  assert.equal(surfaceFor(reset)?.spray.length, 0);
  assert.notEqual(surfaceFor(reset), surfaceFor(next));
});

test('a raised landing supports wet boots and keeps wound height relative to the floor', () => {
  const ramps = [{ x0: -1, x1: 1, z0: -6, z1: 2, y0: 1.35, y1: 1.35 }];
  const field = new Trauma();
  const motion = { kind: 'ground', height: 1.35 } as NonNullable<MissionState['p']['motion']>;
  field.advance({
    ...sample,
    ramps,
    p: { ...player, motion },
    trace: { ...trace, y: 2.4 },
    host: [{ ...target, lift: 1.35 }],
  });
  assert.ok(Math.abs(field.spray[0]!.height - 1.05) < 0.0001);
  assert.equal(field.spray[0]!.lift, 0);
  field.advance({
    ...sample,
    ramps,
    t: 4,
    trace: null,
    p: { ...player, motion, z: -1 },
    host: [{ ...target, lift: 1.35, hp: 0, age: 2, z: -1 }],
  });
  assert.equal(field.prints[0]?.strength, 0);
});
