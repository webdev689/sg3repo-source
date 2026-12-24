import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reels } from '../../platform/introStage.ts';
import type { PursuitState, VehicleState } from '../../rules/vehicles.ts';
import { MARK, SHORT, SPARED, skyAt, STRIKE, walkOf, ways, type Who } from './axisClock.ts';
import { shotAt } from './axisShots.ts';
import { axisHeld, axisMoments, axisSteps } from './axisSound.ts';
import { groundOf, parked, passed, stanceOf, waveAt } from './axisStage.ts';

const chase = {
  ride: 1,
  road: { bends: [[34, 210, 0.4]], hills: [[7, 160, 1.1]], base: 80, half: 5.2 },
} as unknown as PursuitState;
const turret = { yaw: 0, pitch: 0, heat: 0, locked: false, wait: 0, fired: null };
const ride = { id: 1, frame: 'panther', x: 4, y: 90, z: -2660, speed: 9.2, turret } as unknown as VehicleState;
const ground = groundOf(chase, ride);
const everyone = Object.keys(ways) as Who[];
const frames = [...Array(54 * 30).keys()].map((frame) => frame / 30);

test('the film runs its marks in order, inside its reel', () => {
  const marks = Object.values(MARK);
  assert.deepEqual(
    marks,
    [...marks].sort((a, b) => a - b),
  );
  assert.ok(MARK.takes < reels['axis']!);
});

test('the Panther stops short of the ring, clear of the way to it', () => {
  const at = parked(chase, ride, ground, 20);
  assert.equal(at.speed, 0);
  assert.ok(Math.abs(at.z - ground.ring[2] - SHORT) < 0.01);
  assert.equal(parked(chase, ride, ground, 0).z, ride.z);
});

test('only the player is on the ring as the wave reaches it, and it takes the others as they run', () => {
  for (const who of everyone) {
    const reach = (u: number) => {
      const { across, ahead } = walkOf(who, u)!;
      return Math.hypot(across, ahead);
    };
    const taken = frames.find((u) => {
      const stance = stanceOf(who, ground, u);
      return stance && passed(waveAt(ground, u), stance.x, stance.z) >= 0;
    })!;
    assert.ok(Math.abs(taken - MARK.struck) < 0.3, `${who} at ${taken}`);
    if (who === 'You') assert.ok(reach(taken) < 0.1);
    else assert.ok(reach(taken) > SPARED && reach(60) > SPARED, who);
  }
});

test('nobody moves faster than a soldier runs, or jumps from one place to another', () => {
  for (const who of everyone)
    for (const u of frames) {
      const [a, b] = [walkOf(who, u), walkOf(who, u + 1 / 30)];
      if (a && b) assert.ok(Math.hypot(b.across - a.across, b.ahead - a.ahead) * 30 < 9, `${who} at ${u}`);
    }
});

test('every moment has a shot from over the ground, and reduced motion holds each one still', () => {
  const held = new Set<string>();
  for (const u of frames) {
    for (const steady of [false, true]) {
      const lens = shotAt(ground, u, steady);
      assert.ok(Object.values(lens).every(Number.isFinite), `${u}`);
      if (steady) held.add(JSON.stringify(lens));
    }
  }
  assert.ok(held.size <= 20, `${held.size} held views`);
});

test('the blow is heard after its flash, each moment once, and feet only while they walk', () => {
  const told = frames.flatMap((u) => axisMoments(u - 1 / 30, u).map(([voice]) => [u, voice] as const));
  const strike = told.filter(([, voice]) => voice === 'axis.strike');
  assert.equal(strike.length, 1);
  assert.ok(strike[0]![0] > MARK.strikes + STRIKE / 400 && strike[0]![0] < MARK.struck);
  const steps = (from: number, to: number) =>
    frames.filter((u) => u >= from && u < to && axisSteps(u - 1 / 30, u).length).length;
  assert.ok(steps(5.2, 8.8) > 4);
  assert.equal(steps(18, 28), 0);
});

test('the Axis is silent until it shows, and its wave is loudest as it closes over the ring', () => {
  const level = (u: number, id: string) => axisHeld(u).find((sound) => sound.id === id)?.gain ?? 0;
  assert.equal(level(MARK.shows, 'deep'), 0);
  assert.ok(level(28, 'deep') > 0.9 && level(45, 'deep') < 0.3);
  const loudest = frames.reduce((best, u) => (level(u, 'wave') > level(best, 'wave') ? u : best), 0);
  assert.ok(Math.abs(loudest - MARK.struck) < 0.1, `${loudest}`);
  assert.equal(skyAt(MARK.dims).dark, 0);
});
