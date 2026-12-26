import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { guns } from '../arms/guns.ts';
import { isOwn } from '../arms/ordnanceArt.ts';
import type { Gun } from '../run.ts';
import { combatPose, frameAt, sightSample } from './combat.ts';
import { fieldAtlas } from './fieldAtlas.ts';
import { ART } from '../../platform/art.ts';
import { closeup } from './closeup.ts';
import { fieldFrame, fieldPose, plantedFeet, scale } from './fieldPose.ts';
import { defaults, style } from './look.ts';
import { height, nativeHead, validateRig, wardrobe, width, type Rig } from './native.ts';
import type { Ramp } from './look.ts';
import { character } from './uniform.ts';

type State = Parameters<typeof fieldFrame>[0];
/** The guns this bake holds: an ordnance weapon's soldier has its own (`heavySoldier.test.ts`). */
const baked = (Object.keys(guns) as Gun[]).filter((gun) => !isOwn(gun));
const p = { x: -1.4, z: 431.2, vx: 0, vz: 0, yaw: 0, pitch: 0, bob: 0 };
const stance: State = { p, gun: 'Crimson', aim: 0, action: 'idle', act: 0, t: 0, sprint: false, step: 'search' };
const rest = { ...stance, trace: null };
const sample = (changes: Partial<State>, steady = false) => fieldFrame({ ...rest, ...changes }, 0, steady);

test('the movement vector selects all eight native facings independently of the sight', () => {
  for (const sprint of [false, true]) {
    const count = sprint ? 16 : 12;
    for (let dir = 0; dir < 8; dir++)
      for (let i = 0; i < count; i++) {
        const angle = (dir * Math.PI) / 4;
        const bob = 2.35 * scale * (sprint ? 5 : 3) * (i + 0.1);
        const pose = sample({ sprint, p: { ...p, bob, vx: 4 * Math.sin(angle), vz: 4 * Math.cos(angle) } });
        assert.equal(pose.dir, dir);
        assert.equal(pose.look, 4);
        assert.equal(pose.frame, i);
      }
  }
});

test('exposures follow the authored milliseconds even at a fractional sample', () => {
  const ms = [94, 36, 36, 54, 0];
  assert.equal(frameAt(ms, 93.999), 0);
  assert.equal(frameAt(ms, 94), 1);
  assert.equal(frameAt(ms, 130), 2);
  assert.equal(frameAt(ms, 999), 4);
});

test('a repeated frame preserves the sight direction and a new run or gun clears it', () => {
  const snapshot = { ...rest, aim: 1, t: 5 };
  const raised = sightSample(snapshot);
  const dropping = { ...snapshot, t: 5.05, aim: 0.6 };
  const release = sightSample(dropping, raised);
  assert.ok(release.lowering);
  assert.deepEqual(sightSample(dropping, release), release);
  assert.ok(!sightSample({ ...dropping, t: 5.06, aim: 0.7 }, release).lowering);
  assert.ok(!sightSample({ ...dropping, gun: 'Jovian' }, release).lowering);
  assert.ok(!sightSample({ ...dropping, t: 0 }, release).lowering);
});

test('frag and beacon release on the original animation keys even between presentation frames', () => {
  for (const action of ['frag', 'throw'] as const) {
    const at = action === 'frag' ? 0.62 : 0.66;
    assert.equal(sample({ action, act: 0.1 }).cast, null);
    assert.equal(sample({ action, act: at }).cast, action);
    assert.ok(sample({ action, act: at - 0.001 }).throwTime < 0);
    assert.ok(sample({ action, act: at }).throwTime >= 0);
    assert.equal(sample({ action, act: 1.2 }).cast, null);
  }
});

test('the unarmed recruit still winds up and lets go on the frag release tick', () => {
  const cast: Partial<State> = { gun: null, action: 'frag' };
  for (const steady of [false, true]) {
    const wind = sample({ ...cast, act: 0.61 }, steady);
    assert.equal(wind.cast, 'frag');
    assert.ok(wind.throwTime < 0);
    assert.equal(sample({ ...cast, act: 0.62 }, steady).throwTime, 0);
    assert.equal(sample({ ...cast, act: 0.92 }, steady).cast, null);
  }
});

test('one held interaction plants the pilot beside Hale, releasing instantly cancels the reach', () => {
  const held: State = { ...rest, gun: null, rescue: { phase: 'revive', age: 1.5 } };
  const mark = plantedFeet(held);
  assert.ok(Math.abs(Math.hypot(mark.x + 1.75, mark.z - 430) - 0.54) < 1e-6);
  assert.equal(sample(held).kneel, 1);
  const released: State = { ...held, rescue: { phase: 'aid', age: 0.01 } };
  assert.deepEqual(plantedFeet(released), { x: p.x, z: p.z });
  assert.equal(sample(released).kneel, 0);
  assert.equal(sample({ ...held, rescue: { phase: 'loss', age: 0.05 } }).kneel, 1);
  assert.equal(sample({ ...held, rescue: { phase: 'loss', age: 0.71 } }).kneel, 0);
  assert.equal(sample({ ...held, step: 'orbit' }).kneel, 0);
});

test('the near lens preserves ink, transparency and fine details while resolving diagonal edges', () => {
  const native = new Uint32Array(width * height),
    large = new Uint32Array(width * height * 4);
  const ink = 0xff906030;
  native[width] = native[1] = ink;
  closeup(native, large);
  assert.equal(large[0], 0);
  assert.equal(large[width * 2 + 1], ink);
  assert.ok(large.every((c) => !c || c === ink));
  assert.equal(large[2], ink);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const rig = validateRig(JSON.parse(readFileSync(join(stage, 'derived', 'commander', 'rig.json'), 'utf8')) as Rig);
  const packed = inflateSync(readFileSync(join(stage, ART['mission/crew/field'][0])));
  const atlas = fieldAtlas(new Uint8Array(packed).buffer);
  const skins = JSON.parse(readFileSync(join(stage, ART['mission/crew/skin'][0]), 'utf8')) as Ramp[];
  const kit = wardrobe(style(defaults));
  const heads = Array.from({ length: 8 }, (_, i) => nativeHead(rig, kit, i));
  test('only hip shots dwell and play HipLower on its own clock, without pulling ADS back to the belt', () => {
    for (const gun of baked) {
      const stats = guns[gun]!;
      const down = gun === 'Gatling' ? 320 : 200;
      const trace = { kind: gun, x: 1, y: 1, z: 1, born: 3, beam: false, impact: false, organic: false };
      const after = trace.born + stats.interval;
      const target = { ...rest, gun, trace, ammo: {}, p: { ...p, vx: 2, bob: 1 } };
      let last: ReturnType<typeof sightSample> | undefined;
      const take = (ms: number, aim = 0) => {
        const state = { ...target, t: after + ms / 1000, action: ms < 0 ? ('fire' as const) : ('idle' as const), aim };
        last = sightSample(state, last);
        return combatPose(atlas, fieldFrame(state, 0, false), state, false, last)!;
      };
      assert.equal(take(-5).clip, 'Fire');
      const hold = take(239);
      assert.equal(hold.clip, 'Hip');
      const ms = atlas.clip(gun, 'HipLower').ms;
      assert.equal(
        ms.reduce((a, b) => a + b),
        down,
      );
      for (let i = 0; i < down / 20; ++i) {
        assert.deepEqual(take(240 + 20 * i), { ...hold, clip: 'HipLower', index: i });
      }
      assert.equal(take(240 + down).clip, 'Ready');
      assert.equal(take(-5, 1).clip, 'AimFire');
      assert.equal(take(0, 1).clip, 'ADS');
      assert.equal(take(40, 0.4).clip, 'Raise');
      assert.equal(take(180).clip, 'Ready');
      assert.equal(take(260).clip, 'Ready');
      assert.equal(take(-5).clip, 'Fire');
      assert.equal(take(220, 0.25).clip, 'HipToAim');
      assert.equal(take(270, 0.85).clip, 'HipToAim');
      assert.equal(take(310, 1).clip, 'ADS');
      assert.equal(take(400).clip, 'Ready');
    }
  });
  test('each armory clip has the original contact, timing, gait and selected head', () => {
    for (const gun of baked) {
      const stats = guns[gun]!;
      const take = (change: Partial<State>, steady = false, round = 0) => {
        const state = { ...rest, gun, ...change, ammo: { [gun]: stats.mag - 1 - round } };
        return combatPose(atlas, fieldFrame(state, 0, steady), state, steady)!;
      };
      assert.equal(take({}).clip, 'Ready');
      assert.equal(take({ aim: 0.7 }).clip, 'Raise');
      assert.equal(take({ aim: 1 }).clip, 'ADS');
      assert.equal(take({ action: 'fire', aim: 1 }, true).clip, 'ADS');
      assert.equal(take({ action: 'fire' }, true).clip, 'Hip');
      assert.equal(take({ action: 'reload', act: stats.reload / 2 }).clip, 'Reload');
      assert.equal(take({ action: 'reload', act: stats.reload }).clip, 'Ready');
      assert.equal(
        atlas.clip(gun, 'Reload').ms.reduce((a, b) => a + b),
        Math.round(1000 * stats.reload),
      );
      const sidestep = { ...p, vx: 2, bob: 1 };
      assert.equal(take({ p: sidestep }).dir, 2);
      const shot = take({ p: sidestep, action: 'fire', aim: 1, act: 0.04 });
      assert.equal(shot.dir, 4);
      assert.equal(shot.step, take({ p: sidestep }).step);
      assert.equal(shot.clip, 'AimFire');
      const rear = atlas.socket(gun, 'ADS', 4, -1, 0);
      assert.deepEqual(
        rear,
        gun === 'Gatling' ? [49, 24] : gun === 'Jovian' || gun === 'Saturnian' ? [55, 21] : [55, 20],
      );
      if (gun === 'Gatling')
        for (let i = 0; i < 9; i++) assert.equal(take({ action: 'fire' }, false, i).index, 6 + 3 * i);
      for (const clip of [
        'ADS',
        'Hip',
        'Ready',
        'Sprint',
        'Reload',
        'Fire',
        'AimFire',
        'Raise',
        'HipRaise',
        'HipLower',
        'HipToAim',
      ] as const) {
        const { ms, moving } = atlas.clip(gun, clip);
        const facings = new Set<string>();
        for (let d = 0; d < 8; d++) {
          for (const step of moving ? [-1, 0, 6, 11] : [-1]) {
            const i = Math.floor(ms.length / 2);
            const { pixels, muzzle } = atlas.cell(gun, clip, d, step, i, heads[d]!, skins[kit.tone]!);
            assert.deepEqual(muzzle, atlas.socket(gun, clip, d, step, i));
            assert.ok(pixels.some(Boolean));
            if (step === -1) facings.add(Buffer.from(pixels.buffer).toString('base64'));
          }
        }
        assert.equal(facings.size, 8, gun + ' ' + clip);
      }
    }
  });
  test('staged field poses keep the selected native rig and leave the shared bones untouched', () => {
    const shared = JSON.stringify(rig.bones);
    const draw = character(rig, wardrobe(style(defaults)));
    const motion = {
      kind: 'ground',
      tick: 8,
      height: 0,
      crouch: 0,
      impact: 0,
      armed: true,
      ledge: 0,
      low: false,
      charge: 1,
    } as const;
    const pose = (changes: Partial<State>) => fieldPose(rig, sample(changes));
    const normal = pose({});
    for (const kind of ['jump', 'boost', 'fall', 'climb', 'mantle', 'slide', 'ground'] as const) {
      const f = sample({ p: { ...p, motion: { ...motion, kind, crouch: kind === 'slide' ? 1.7 : 0 } } });
      const body = fieldPose(rig, f);
      if (kind === 'slide') assert.ok(body.hip[1] > normal.hip[1] + 14);
      if (kind === 'jump' || kind === 'boost') assert.ok(body.limbs[0].B![1] < 61);
      const pixels = draw(f.clip, f.frame, f.dir, body);
      assert.ok(pixels.some(Boolean));
      assert.ok(
        pixels.every(
          (v, j) => !v || (j % width > 8 && j % width < width - 8 && j >= width * 3 && j < width * (height - 2)),
        ),
      );
    }
    assert.equal(JSON.stringify(rig.bones), shared);
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

test('a field revive faces the selected teammate and plants the same knee anywhere on the map', () => {
  const run: State = { ...rest, step: 'siege', p: { ...p, x: 12, z: -24 } };
  for (const side of [1, -1]) {
    const aid = { target: { x: 12 + side * 1.5, z: -24 }, age: 1 };
    const frame = fieldFrame(run, 0, false, aid);
    assert.equal(frame.kneel, 1);
    assert.equal(frame.dir, side === 1 ? 2 : 6);
    const feet = plantedFeet(run, aid);
    assert.ok(Math.abs(Math.abs(aid.target.x - feet.x) - 0.54) < 1e-6);
    assert.equal(feet.z, -24);
  }
  assert.deepEqual(plantedFeet(run), { x: 12, z: -24 });
  assert.equal(fieldFrame(run, 0, false).kneel, 0);
});
