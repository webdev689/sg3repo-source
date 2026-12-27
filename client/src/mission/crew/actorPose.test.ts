import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ART } from '../../platform/art.ts';
import type { Firearm, GunAtlas } from '../arms/firearmAtlas.ts';
import type { ArmoryState } from '../../platform/armory.ts';
import { actions, actorIndex, decodeActor, type ActorBank } from './actorBank.ts';
import { actorKey, actorPose } from './actorPose.ts';
import { fieldFrame } from './fieldPose.ts';
import type { Ramp } from './look.ts';

const arm: ArmoryState = {
  foundry: 'Dorset',
  weapon: 'Marshal',
  variant: 8,
  sight: 0,
  mag: 6,
  interval: 0.38,
  reload: 1.9,
  commit: 1.2,
  rounds: 2,
  loadedRounds: 6,
  reserve: 9,
  heat: 0,
  pressure: 0,
  damage: 42,
  rpm: 120,
  range: 28,
  capacity: 24,
  shot: -1,
};
const rest = {
  gun: 'Dorset',
  step: 'search',
  sprint: false,
  action: 'idle',
  t: 5,
  act: 0,
  aim: 0,
  p: { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, bob: 0 },
  armory: arm,
  trace: null,
} as const;
const field = fieldFrame(rest, 0, false);
const bank: ActorBank = {
  clip(_, action) {
    const ms = action === 'Reload' ? [40, 40, 60, 60] : action === 'HipLower' ? [40, 40, 40, 0] : [20, 20, 40, 300];
    return { ms, moving: true, fires: [] };
  },
  socket() {
    throw Error('Pose selection must not decode pixels');
  },
  cell() {
    throw Error('Pose selection must not decode pixels');
  },
};
const take = (state: Parameters<typeof actorPose>[1], steady = false) =>
  actorPose(field, state, steady, undefined, () => bank)!;

test('actors match the active foundry, optic and Marshal cylinder without taking over the Gatling', () => {
  assert.equal(actorKey('Dorset', arm), 'Marshal/0');
  assert.equal(actorKey('Dorset', { ...arm, mag: 9 }), 'Marshal/1');
  assert.equal(actorKey('Dorset', { ...arm, weapon: 'Oracle', variant: 5, sight: 3 }), 'Oracle/3');
  assert.equal(actorKey('Dorset', { ...arm, sight: 1 }), 'Marshal/0', 'no soldier is drawn with a handgun’s glass');
  assert.equal(actorKey('Crimson', arm), 'Claret/0');
  assert.equal(actorKey('Gatling', arm), undefined);
  assert.equal(actorKey(null, arm), undefined);
});

test('room shot age, rapid fire hold, steady and proportional reload survive a camera switch', () => {
  const fire = { ...rest, action: 'fire' as const, act: 0.25, armory: { ...arm, shot: 0.045 } };
  assert.equal(take(fire).index, 2);
  assert.equal(take({ ...fire, aim: 1 }).clip, 'AimFire');
  assert.equal(take({ ...fire, aim: 1 }, true).clip, 'ADS');
  assert.equal(take(fire, true).clip, 'Hip');
  assert.equal(take({ ...fire, armory: { ...arm, interval: 0.08, shot: 0.018 } }).index, 0);
  assert.equal(take({ ...fire, armory: { ...arm, interval: 0.08, shot: 0.076 } }).index, 3);
  const loading = { ...rest, action: 'reload' as const, act: arm.reload * 0.5 };
  assert.equal(take(loading).clip, 'Reload');
  assert.equal(take(loading).index, 2);
  assert.equal(take({ ...loading, act: arm.reload }).clip, 'Ready');
  assert.equal(take({ ...rest, aim: 0.7 }).clip, 'Raise');
});

test('an invalid or truncated R5 range table cannot select another sight', () => {
  const header = new TextEncoder().encode(
    JSON.stringify(Object.fromEntries(Array.from({ length: 55 }, (_, i) => ['Gun/' + i, 2]))),
  );
  assert.throws(() => actorIndex(header.buffer, 2157));
  assert.equal(actorIndex(header.buffer, 2158).get('Gun/54')?.start, 2156);
  assert.throws(() => actorIndex(header.buffer, 2159));
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('the staged 54 views and both Marshal cylinders retain R5 contacts, recoil and the custom Commander head', async () => {
    const bytes = readFileSync(join(stage, ART['mission/crew/armory'][0]));
    const directory = actorIndex(new Uint8Array(bytes.subarray(0, 2048)).buffer, bytes.length);
    const guns = JSON.parse(readFileSync(join(stage, ART['mission/arms/firearms'][0]), 'utf8')) as GunAtlas;
    const head = new Uint32Array(96 * 80).fill(0xffe02bfe);
    const mask = new Uint8Array(head.length);
    const skin: Ramp = ['#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'];
    // Direct gunThird anchors at dir 2, ready, ADS, hip +20ms, ADS +40ms, reload 54%.
    const sockets: Record<string, number[][]> = {
      Carmine: [
        [75, 33],
        [78, 28],
        [76, 28],
        [76, 24],
        [74, 31],
      ],
      Undertow: [
        [75, 33],
        [78, 28],
        [75, 28],
        [75, 25],
        [75, 43],
      ],
      Equinox: [
        [75, 33],
        [78, 28],
        [76, 29],
        [76, 25],
        [75, 31],
      ],
      Marshal: [
        [75, 33],
        [78, 28],
        [76, 28],
        [76, 24],
        [75, 40],
      ],
    };
    const seen = new Set<Firearm>();
    for (const [key, { start, length }] of directory) {
      const [weapon, option] = key.split('/');
      const view = guns[weapon!]!.views[weapon === 'Marshal' ? 0 : Number(option)];
      assert.ok(view, key);
      seen.add(view);
      const part = new Blob([new Uint8Array(bytes.subarray(start, start + length))]);
      const atlas = await decodeActor(key, part);
      for (const clip of actions) {
        const { ms, moving } = atlas.clip(key, clip);
        for (let dir = 0; dir < 8; dir++)
          for (const step of moving ? [-1, 0, 7, 11] : [-1]) {
            const frame = Math.floor(ms.length / 2);
            const { pixels, muzzle } = atlas.cell(key, clip, dir, step, frame, head, skin, mask);
            assert.deepEqual(muzzle, atlas.socket(key, clip, dir, step, frame));
            assert.ok(mask.some(Boolean), key + ' ' + clip + ' dir ' + dir);
            assert.ok(pixels.some(Boolean));
          }
      }
      if (sockets[weapon!] && option === '0') {
        const ms = atlas.clip(key, 'Reload').ms;
        let t = ms.reduce((a, b) => a + b, 0) * 0.54;
        const i = ms.findIndex((d) => (t -= d) < 0);
        const anchors = [
          atlas.socket(key, 'Ready', 2, -1, 0),
          atlas.socket(key, 'ADS', 2, -1, 0),
          atlas.socket(key, 'Fire', 2, -1, 1),
          atlas.socket(key, 'AimFire', 2, -1, 2),
          atlas.socket(key, 'Reload', 2, -1, i),
        ];
        assert.deepEqual(anchors, sockets[weapon!], key);
      }
    }
    assert.equal(seen.size, 54);
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
