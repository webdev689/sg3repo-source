import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gust } from './drift.ts';
import { fletcher, impactTrack, strikePoint, strikeTrail, type Track } from './strike.ts';
import type { G } from '../render/g.ts';

test('the right barrel leads and each redirected tracer and cooled scar use the same ground point', () => {
  const track: Track = [[32, -104], [-33, -113], null, [22, -109]];
  const depth = (x: number, z: number) => (x === 32 && z === -104 ? 0.32 : 0);
  assert.deepEqual(strikePoint(track, 1, 0, depth), [32, -0.2, -104]);
  assert.deepEqual(strikePoint(track, -1, 0, depth), [-33, 0.12, -113]);
  assert.deepEqual(strikePoint(track, -1, 1, depth), [22, 0.12, -109]);
  assert.deepEqual(strikePoint(track, 1, 1, depth), strikePoint([], 1, 1, depth));
  const centres: number[][] = [];
  const draw = { tri: (first: number[]) => centres.push(first) } as unknown as G;
  impactTrack(draw, 7, track, depth);
  assert.ok(centres.some(([x, y, z]) => x === 32 && y! < -0.29 && z === -104));
  assert.ok(centres.some(([x, y, z]) => x === -33 && y! > 0 && z === -113));
  assert.ok(centres.some(([x, , z]) => x === 22 && z === -109));
  assert.ok(!centres.some(([x, , z]) => Math.abs(x!) === 1.21 && z === -120));
});

test('a rotary tracer reaches the victim on the impact beat, and never draws a collapsed rod', () => {
  const at = (beat: number) => strikeTrail([0, 8, -108], [0, 0, -102], beat);
  assert.equal(at(0), null);
  assert.deepEqual(at(0.32)?.[1], [0, 4, -105]);
  assert.ok(at(0.639)![1][1] > 0);
  assert.equal(at(0.64)?.[1][1], 0);
  assert.equal(at(0.84), null);
});

test('steady fire preserves tracer geometry without the pulsing white muzzle and hot fragment lights', () => {
  const shot = (steady: boolean) => {
    const lights = new Map<string, number>();
    let tracers = 0;
    const draw = {
      tri() {},
      quad() {},
      rod(_a: unknown, _b: unknown, _size: number, color: string) {
        if (color === '#ffe6a3') tracers++;
      },
      glow(_x: number, _y: number, _z: number, _r: number, color: string, strength: number) {
        lights.set(color, Math.max(lights.get(color) ?? 0, strength));
      },
    } as unknown as G;
    fletcher(draw, 2.21, [], () => 0, steady);
    return { tracers, lights };
  };
  const normal = shot(false),
    steady = shot(true);
  assert.ok(normal.tracers > 0);
  assert.equal(steady.tracers, normal.tracers);
  assert.ok(normal.lights.has('#ffffae'));
  assert.ok(!steady.lights.has('#ffffae'));
  assert.ok(!steady.lights.has('#ff8a46'));
  assert.ok(steady.lights.get('#ffe294')! < normal.lights.get('#ffe294')!);
});

test("steady holds the strafe's gun light still in place of its ten-a-second flicker", () => {
  const light = (strafe: number, steady: boolean) => {
    const seen: number[] = [];
    const draw = new Proxy(
      {},
      {
        get: (_, name) =>
          name === 'glow'
            ? (_x: number, _y: number, _z: number, _r: number, color: string, strength: number) => {
                if (color === '#ff8e5b') seen.push(strength);
              }
            : () => {},
      },
    ) as unknown as G;
    gust(draw, 0, strafe, steady);
    return seen;
  };
  const times = [3, 3.03, 3.06, 3.09, 3.12];
  const swing = (steady: boolean) => {
    const all = times.flatMap((t) => light(t, steady));
    return Math.max(...all) - Math.min(...all);
  };
  assert.ok(swing(false) > 0.2);
  assert.equal(swing(true), 0);
  assert.equal(light(3, true).length, 2);
});

test('all sixty scars have the correct terrain clearance on a slope', () => {
  const track = Array.from({ length: 60 }, (_, i) => [i - 30, -120] as const);
  const depth = (x: number, z: number) => 0.2 + 0.002 * x + 0.12 * (z + 120);
  const sample: number[][] = [];
  const g = { tri: (a: number[], b: number[], c: number[]) => sample.push(a, b, c) } as unknown as G;
  impactTrack(g, 7, track, depth);
  assert.equal(sample.length, 60 * 7 * 3);
  for (const [x, y, z] of sample) {
    const clearance = y! + depth(x!, z!);
    assert.ok(clearance > 0.021 && clearance < 0.029);
  }
  // A flat field takes one centre sample per round and no extra rim lookups.
  let samples = 0;
  impactTrack(
    g,
    7,
    track,
    () => {
      samples++;
      return 0;
    },
    [],
  );
  assert.equal(samples, 60);
});
