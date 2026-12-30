import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ART, artAt } from '../../platform/art.ts';
import { movingSkins, type WeaponSkin } from '../../../../shared/armory.ts';
import type { Firearm, GunAtlas } from '../arms/firearmAtlas.ts';
import type { ArmoryState } from '../../platform/armory.ts';
import { actions, actorBank, actorIndex, decodeActor, type ActorBank } from './actorBank.ts';
import { actorKey, actorPose } from './actorPose.ts';
import { fieldFrame } from './fieldPose.ts';
import { style, type Ramp } from './look.ts';
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import { Paper, shown } from './figuresForTests.ts';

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

test('the moving finish stays with its equipped serial through every firing stance', () => {
  for (const skin of movingSkins) {
    const armory = { ...arm, skin };
    const ready = { ...rest, armory };
    assert.equal(take(ready).finish, skin);
    assert.equal(take({ ...ready, action: 'fire', aim: 1, armory: { ...armory, shot: 0 } }).finish, skin);
    assert.equal(take({ ...ready, action: 'reload' }).finish, skin);
    assert.equal(actorPose({ ...field, gun: 'Crimson' }, ready, false, undefined, () => bank)?.finish, undefined);
  }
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
  test('a stationary squadmate reuses the posed body and stops the paint clock in steady mode', async (t) => {
    globalThis.OffscreenCanvas = Paper as unknown as typeof OffscreenCanvas;
    const { fieldActor } = await import('./fieldPlayer.ts');
    const { load } = await import('./atlas.ts');
    const { loadTravel } = await import('./combat.ts');
    const { loadBlade } = await import('../arms/blade.ts');
    const bytes = readFileSync(join(stage, ART['mission/crew/armory'][0]));
    t.mock.method(globalThis, 'fetch', (url: string, init: RequestInit) => {
      if (url === artAt('mission/crew/armory')) {
        const range = new Headers(init.headers).get('Range')!;
        const [start, end] = range.slice(6).split('-').map(Number);
        return Promise.resolve(new Response(bytes.subarray(start, end! + 1), { status: 206 }));
      }
      const name = (
        [
          'mission/crew/rig',
          'mission/crew/skin',
          'mission/arms/blade',
          'mission/crew/field',
          'mission/crew/travel',
        ] as const
      ).find((key) => artAt(key) === url);
      assert.ok(name, url);
      return Promise.resolve(new Response(readFileSync(join(stage, ART[name][0]))));
    });
    await Promise.all([load(), loadBlade(), loadTravel()]);
    // Stay in the same turn so the fitted view cannot arrive between samples. Crouching then
    // goes through a second bank with its own palette and independent movement clock.
    const fallback = fieldActor();
    const paint = (low: boolean, time: number, skin?: WeaponSkin, steady = false) => {
      const motion = low ? { kind: 'ground', tick: 0, crouch: 1, low: true } : undefined;
      const run = { ...rest, p: { ...rest.p, motion }, t: time, armory: { ...arm, skin } } as unknown as Run;
      return shown(fallback(run, style({}), steady, false, Math.PI / 2)).texels;
    };
    for (const low of [false, true]) {
      const plain = paint(low, 0);
      const first = paint(low, 0, 'nebula');
      assert.notDeepEqual(first, plain);
      assert.notDeepEqual(paint(low, 1.75, 'nebula'), first);
      assert.deepEqual(paint(low, 2, 'nebula', true), first);
      assert.notDeepEqual(paint(low, 2, 'solar'), first);
      assert.deepEqual(paint(low, 2), plain);
    }
    const key = actorKey(rest.gun, arm)!;
    for (let i = 0; i < 500 && !actorBank(key); i++) await new Promise((done) => setTimeout(done, 10));
    const atlas = actorBank(key)!;
    const decode = t.mock.method(atlas, 'cell');
    const actor = fieldActor();
    let sends = 0;
    const g = { dirty: () => sends++ } as unknown as G;
    const draw = (time: number, steady = false, skin: WeaponSkin = 'nebula') => {
      const run = { ...rest, t: time, armory: { ...arm, skin } } as unknown as Run;
      return actor(run, style({}), steady, false, Math.PI / 2, g);
    };
    const first = shown(draw(0));
    draw(0.08);
    assert.equal(sends, 1);
    const later = shown(draw(1.55));
    assert.equal(later.readBack, 0);
    assert.notDeepEqual(later.texels, first.texels);
    assert.deepEqual(shown(draw(1.56, true)), first);
    draw(3, true);
    assert.equal(sends, 3);
    assert.equal(decode.mock.callCount(), 1);
    draw(3, false, 'solar');
    draw(4, false, 'solar');
    assert.equal(sends, 4);
    assert.equal(decode.mock.callCount(), 2);
  });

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
