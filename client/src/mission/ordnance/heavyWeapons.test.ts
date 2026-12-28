import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import type { Run } from '../run.ts';
import type { Debris } from './debris.ts';
import type { V } from './kit.ts';
import { Lobs } from './lobs.ts';
import { stream } from './stream.ts';

/** What the Lobber leaves in the air: its smoke, its lit fuses and its brass. */
function range() {
  const left: string[] = [];
  const debris = {
    wisp: () => left.push('smoke'),
    flare: () => left.push('fuse'),
    brass: () => left.push('case'),
    cases: () => [],
  } as unknown as Debris;
  const faces: V[][] = [];
  const g = { tri: (...at: unknown[]) => faces.push(at as V[]), quad: (...at: unknown[]) => faces.push(at as V[]) };
  const lobs = new Lobs(debris);
  let locked = 0;
  return {
    faces,
    see: (run: Partial<Run>, steady = false) => {
      left.length = 0;
      faces.length = 0;
      const p = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 };
      const whole = { t: 1, p, gun: 'Lobber', action: 'idle', act: 0, ammo: { Lobber: 6 }, ...run } as unknown as Run;
      lobs.draw(
        g as unknown as G,
        whole,
        steady,
        () => undefined,
        () => locked++,
      );
      return [...left];
    },
    locked: () => locked,
  };
}
const grenade = (z: number, fuse = -1) => [3, 0, 2, z, 0, 0, -29, 0.5, 0, fuse];

test('a grenade is drawn where the rules have it, and leaves smoke every so far', () => {
  const { see, faces } = range();
  assert.deepEqual(see({ lobs: [grenade(-8)] }), ['smoke']);
  assert.ok(faces.length > 80);
  const [x, y, z] = faces[0]![0]!;
  assert.ok(Math.hypot(x, y - 2, z + 8) < 0.12, 'its first face is by its place');
  assert.deepEqual(see({ lobs: [grenade(-8.4)] }), [], 'too close to the last of it');
  assert.deepEqual(see({ lobs: [grenade(-9)] }), ['smoke']);
});

test('one that has bounced blinks as it counts down, or glows evenly in calm mode', () => {
  const lit = (steady: boolean) => {
    const { see } = range();
    const ticks = Array.from({ length: 60 }, (_, i) => see({ lobs: [grenade(-8, 1.4 - i / 60)] }, steady));
    return ticks.filter((left) => left.includes('fuse')).length;
  };
  assert.ok(lit(false) > 15 && lit(false) < 40, `${lit(false)} of 60`);
  assert.equal(lit(true), 60);
});

test('a drum change leaves one case for each round fired, and locks once', () => {
  const { see, locked } = range();
  see({ ammo: { Lobber: 2 } });
  const left = Array.from({ length: 160 }, (_, i) =>
    see({ action: 'reload', act: i / 60, ammo: { Lobber: i / 60 < 1.12 ? 2 : 0 } }),
  ).flat();
  assert.equal(left.filter((what) => what === 'case').length, 4);
  assert.equal(locked(), 1);
});

test('the muzzle lights what is before it for a moment, and never in calm mode', () => {
  const run = (act: number) =>
    ({ gun: 'Lobber', action: 'fire', act, p: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 } }) as unknown as Run;
  const lamp = Lobs.flash(run(0), false)!;
  assert.deepEqual(
    lamp.map((v) => Math.round(v * 100) / 100),
    [0, 1.6, -1.8, 0.75],
  );
  assert.equal(Lobs.flash(run(0.1), false), undefined);
  assert.equal(Lobs.flash(run(0), true), undefined);
});

test('the jet runs unbroken from the nozzle, and its pieces never stand apart', () => {
  const data = new Float32Array(4000 * 11);
  const jet = { data, floats: 11, count: 0, next: () => jet.count++ * 11 };
  const view = { eye: [0, 1.6, 0], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, -1] };
  const layer = { jet, view, uniform: new Float32Array(4096) } as unknown as StrikeLayer;
  const time = 1;
  const globs = Array.from({ length: 24 }, (_, i) => {
    const age = (24 - i) / 44;
    return [0.2, 1.5, -0.6 - 26 * age, 0, 0, -26, time - age, 0.3, 1, 1, 0, 0];
  });
  stream(layer, globs, time, 0, { at: [0.2, 1.45, -0.6], way: [0, 0, -1], press: 1 }, () => undefined);
  const body = Array.from({ length: jet.count }, (_, i) => [...data.slice(i * 11, i * 11 + 11)]);
  const near = body.filter(([, , z]) => z! > -1.2);
  assert.ok(near.length && Math.max(...near.map(([, , z]) => z!)) > -0.75, 'it begins at the nozzle');
  const deep = body.map(([, , z, , wide]) => [z!, wide!] as const).sort(([a], [b]) => b - a);
  for (const [i, [z, wide]] of deep.entries())
    if (i) assert.ok(deep[i - 1]![0] - z < Math.max(wide, deep[i - 1]![1]), `a gap at ${z}`);
});

test('a remote jet follows its own fresh muzzle without moving any simulated fuel', () => {
  const data = new Float32Array(100 * 11);
  const jet = { data, floats: 11, count: 0, next: () => jet.count++ * 11 };
  const view = { eye: [0, 1.6, 0], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, -1] };
  const layer = { jet, view, uniform: new Float32Array(4096) } as unknown as StrikeLayer;
  const fuel = [1, 0, -3, 26, 0, 0, 0.988, 0.3, 1, 1, 0, 2];
  const globs = [fuel, [...fuel.slice(0, 11), 1]];
  const nozzle = { at: [0, 1.5, -4], way: [1, 0, 0], press: 1 } as const;
  let blooms = 0;
  stream(layer, globs, 1, 2, nozzle, () => blooms++, true);
  assert.equal(blooms, 1);
  assert.ok(Math.abs(data[0]! - 0.312) < 0.02);
  const end = (jet.count - 1) * jet.floats;
  assert.deepEqual([...data.slice(end, end + 3)], [0, 1.5, -4]);
  assert.equal(data[end + 6], 2);
  assert.deepEqual(fuel.slice(0, 3), [1, 0, -3]);
  jet.count = 0;
  stream(layer, globs, 1.06, 2, nozzle, () => blooms++, true);
  assert.equal(blooms, 1);
  assert.equal(jet.count, 1);
  assert.ok(data[0]! > 0.99);
  jet.count = 0;
  const low = [1, 0, -3, 15.6, 0, 0, 0.988, 0.3, 1, 0.2, 0, 2];
  stream(layer, [low], 1, 2, { ...nozzle, press: 0.2 }, () => undefined, true);
  assert.ok(Math.abs(data[0]! - 0.1872) < 0.02);
});
