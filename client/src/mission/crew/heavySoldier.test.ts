import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART, artAt } from '../../platform/art.ts';
import type { Run } from '../run.ts';
import { fieldFrame, scale } from './fieldPose.ts';
import { heavyAtlas, heavyPose, heavyTravel, holdSample, type Hold } from './heavySoldier.ts';
import type { Ramp } from './look.ts';
import { ordnancePack } from './ordnancePack.ts';

const p = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, bob: 0 };
type Changes = Partial<Omit<Run, 'p'>> & { p?: Partial<Run['p']> };
const at = (changes: Changes): Run =>
  ({
    ...{ gun: 'Lobber', aim: 0, action: 'idle', act: 0, t: 0, sprint: false, step: 'operation', ammo: {}, heavy: {} },
    ...changes,
    p: { ...p, ...changes.p },
  }) as unknown as Run;

test('the gun comes to the hip for a shot, is held there and goes back', () => {
  let hold: Hold | undefined;
  const raised: number[] = [];
  for (let tick = 0; tick < 120; tick++) {
    const t = tick / 60;
    const shot = t >= 0.1 && t < 0.66;
    hold = holdSample(at({ t, action: shot ? 'fire' : 'idle', act: shot ? t - 0.1 : 0 }), hold);
    raised.push(hold.raised);
  }
  const when = (seconds: number) => raised[Math.round(seconds * 60)]!;
  assert.equal(when(0.05), 0);
  assert.equal(when(0.4), 1, 'up for the shot');
  assert.equal(when(0.55), 1, 'and held a moment after it');
  assert.ok(when(0.7) > 0 && when(0.7) < 1, 'then going back');
  assert.equal(when(1), 0);
});

test('the first shot is already at the hip, even between two snapshots with the same time', () => {
  const rest = holdSample(at({ t: 1 }));
  const first = holdSample(at({ t: 1, action: 'fire' }), rest);
  assert.equal(first.raised, 1);
  assert.equal(holdSample(at({ t: 1.11 }), first).raised, 1);
  assert.equal(holdSample(at({ t: 1, gun: 'Flamethrower' }), first).raised, 0);
  assert.equal(holdSample(at({ t: 1, gun: 'Flamethrower', heavy: { press: 1 } })).raised, 1);
  assert.equal(holdSample(at({ t: 0 }), first).raised, 0);
});

test('the drawn gun tilts a step at a time, and does not flicker between two', () => {
  const looks = (pitch: number, last?: Hold) => holdSample(at({ p: { pitch } }), last);
  const up = looks(0.25);
  assert.equal(looks(0.15).tilt, 0);
  assert.equal(up.tilt, 1);
  assert.equal(looks(0.15, up).tilt, 1, 'a little lower is not enough to turn it back');
  assert.equal(looks(0.1, up).tilt, 0);
  assert.equal(looks(-0.9).tilt, -1);
});

test('the first soldier seen with one has their pictures fetched', (context) => {
  const asked: string[] = [];
  context.mock.method(globalThis, 'fetch', (url: string) => {
    asked.push(url);
    return new Promise(() => undefined);
  });
  const run = at({});
  for (let frame = 0; frame < 3; frame++) assert.equal(heavyPose(fieldFrame(run, 0, false), run, false), undefined);
  const files = (['soldier', 'travel'] as const).map((name) => artAt(`mission/ordnance/${name}`));
  assert.deepEqual(asked, files, 'once, and not again while they come');
});

const stage = process.env['STARGRIM_REFERENCE'];
if (stage) {
  const read = (name: 'soldier' | 'travel') =>
    new Uint8Array(inflateSync(readFileSync(join(stage, ART[`mission/ordnance/${name}`][0])))).buffer;
  const art = [heavyAtlas(read('soldier')), heavyTravel(read('travel'))] as const;
  const show = (run: Run, hold = holdSample(run)) => heavyPose(fieldFrame(run, 0, false), run, false, hold, art)!;

  test('each thing the hands do has its own clip, on the stride the soldier walks', () => {
    const clip = (changes: Changes, raised = 0) => {
      const run = at(changes);
      return show(run, { ...holdSample(run), raised }).clip;
    };
    assert.equal(clip({}), 'Ready');
    assert.equal(clip({ aim: 1 }), 'ADS');
    assert.equal(clip({ aim: 1, p: { pitch: 0.4 } }), 'ADSUp');
    assert.equal(clip({ aim: 0.5, p: { pitch: -0.4 } }), 'RaiseDown');
    assert.equal(clip({ action: 'fire', act: 0.05 }, 1), 'Fire');
    assert.equal(clip({ gun: 'Flamethrower', heavy: { press: 1 } }, 1), 'Fire');
    assert.equal(clip({ gun: 'Flamethrower', heavy: { press: 1 }, aim: 1 }), 'AimFire');
    const first = show(at({ action: 'fire', act: 0.05 }));
    assert.equal(first.clip, 'Fire');
    assert.equal(first.index, 1);
    assert.equal(show(at({ action: 'fire', aim: 0.7 })).clip, 'AimFire');
    const loading = show(at({ action: 'reload', act: 1.95 }));
    assert.deepEqual([loading.clip, loading.index], ['Reload', 24]);
    const bob = 2.35 * scale * 3 * 4.1;
    const walking = show(at({ p: { vz: -4, bob } }));
    assert.equal('step' in walking && walking.step, 4);
  });

  test('crouched, climbing and slung, the soldier keeps the weapon', () => {
    const motion = {
      kind: 'ground',
      tick: 0,
      height: 0,
      crouch: 1,
      impact: 0,
      armed: true,
      ledge: 0,
      low: true,
      charge: 1,
    };
    const low = show(at({ p: { motion } as unknown as Run['p'] }));
    assert.deepEqual(['travel' in low, low.clip], [true, 'low']);
    assert.equal(show(at({ action: 'equip', act: 0.05 })).clip, 'draw');
  });

  test('every exposure draws, with its muzzle in the picture and the pack on the back', () => {
    const head = new Uint32Array(65536);
    const skin = ['#000000', '#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] as unknown as Ramp;
    const seen = new Uint8Array(96 * 80);
    let joints = new Int16Array(30);
    const dress = (pose: Int16Array) => ((joints = pose as typeof joints), new Uint32Array(96 * 80));
    for (const gun of ['Flamethrower', 'Lobber'] as const)
      for (let dir = 0; dir < 8; dir++)
        for (const draw of [
          (cloth?: typeof dress) => art[0].cell(gun, 'FireUp', dir, 3, 1, head, skin, seen, cloth),
          (cloth?: typeof dress) => art[1].cell(gun, 'climb', dir, 40, head, skin, seen, cloth),
        ]) {
          const { pixels, muzzle } = draw();
          assert.ok(pixels.filter(Boolean).length > 400, `${gun} ${dir}`);
          assert.ok(muzzle[0] < 96 && muzzle[1] < 80, `${gun} ${dir} ${String(muzzle)}`);
          draw(dress);
          const bare = pixels.slice();
          ordnancePack(pixels, new Uint8Array(96 * 80), joints, dir, 2);
          const added = pixels.filter((texel, i) => texel !== bare[i]).length;
          // Only a corner of it shows past a soldier seen from in front.
          assert.ok(added > (dir > 2 && dir < 6 ? 150 : dir ? 8 : -1), `${gun} ${dir}: ${added}`);
        }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
