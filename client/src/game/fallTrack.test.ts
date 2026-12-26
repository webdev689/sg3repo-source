import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FallSound } from '../platform/soundSaid.ts';
import type { MissionEnemy } from '../rules/enemies.ts';
import type { MissionState } from '../rules/mission.ts';
import { FallTrack } from './fallTrack.ts';

function field() {
  const track = new FallTrack();
  const calls: (FallSound | 'prepare' | null)[] = [];
  const fire = (t: number, host: Partial<MissionEnemy>[], flags: Partial<MissionState> = {}) => {
    const run = {
      t,
      step: 'pad',
      p: { x: 0, z: 0, yaw: 0 },
      host: host.map((enemy) => ({
        t: 1,
        kind: 'soldier',
        id: 1,
        x: 0,
        z: -16,
        rifle: { facing: Math.PI },
        ...enemy,
      })),
      ...flags,
    } as MissionState;
    track.follow(run, (cue) => calls.push(cue));
    return calls.splice(0);
  };
  return fire;
}

test('the worker sends each new contact once, holds direction across a finish and cuts on retry', () => {
  const tick = field();
  const wound = { wounds: [{ born: 1, j: 1, x: 0, y: 1, z: -16, yaw: 0 }] };
  const fall = { ...wound, fall: 'reach', downAt: 2, downYaw: Math.PI / 2 } as const;
  const finish = { ...fall, finishAt: 0.8, finishZone: 'arm' } as const;
  assert.deepEqual(tick(0, [], { step: 'boss' }), []);
  assert.deepEqual(tick(0.5, []), ['prepare']);
  assert.deepEqual(tick(1, [wound]), [{ actor: 1, take: 'wound', at: [0, -16], direction: 0, gain: 0.29 }]);
  assert.deepEqual(tick(1.02, [wound]), []);
  assert.deepEqual(tick(2, [fall]), [{ actor: 1, take: 'reach', at: [0, -16], direction: 2, gain: 0.56 }]);
  assert.deepEqual(tick(2.8, [finish]), [{ actor: 1, take: 'interrupt', at: [0, -16], direction: 2, gain: 0.56 }]);
  assert.deepEqual(tick(3, [finish], { step: 'siege' }), []);
  assert.deepEqual(tick(4, [], { dead: true }), [null]);
  assert.deepEqual(tick(1, [wound]).length, 2);
  assert.deepEqual(tick(1.05, [], { step: 'title' }), [null]);
});

test('a fall turned left for right is heard from the side it is drawn on', () => {
  const tick = field();
  const fall = { fall: 'chest', downAt: 2, downYaw: Math.PI / 2 } as const;
  const side = (mirror: boolean) => (tick(2, [{ ...fall, mirror, id: mirror ? 1 : 2 }]).at(-1) as FallSound).direction;
  assert.deepEqual([side(false), side(true)], [2, 6]);
});

test('a resumed view ignores settled bodies and Lattice actors and places the live impacts', () => {
  const tick = field();
  const fall = { fall: 'head', downAt: 8 } as const;
  assert.deepEqual(
    tick(8, [
      { ...fall, downAt: 0 },
      { ...fall, id: 2, t: -1 },
      { ...fall, id: 3, kind: 'husk' },
      { ...fall, id: 4, x: -16, z: 0 },
      { ...fall, id: 5, x: 16, z: 0, downAt: 7, finishAt: 1, finishZone: 'blast' },
    ]),
    [
      'prepare',
      { actor: 4, take: 'head', at: [-16, 0], direction: 0, gain: 0.56 },
      { actor: 5, take: 'gib', at: [16, 0], direction: 0, gain: 0.56 },
    ],
  );
});
