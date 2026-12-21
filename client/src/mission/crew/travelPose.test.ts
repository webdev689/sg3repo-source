import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import type { Gun, Run } from '../run.ts';
import { fieldFrame, scale } from './fieldPose.ts';
import { travelAtlas } from './travelAtlas.ts';
import { travelPose } from './travelPose.ts';

const stage = process.env.STARGRIM_REFERENCE;
const armed: Gun[] = ['Dorset', 'Saturnian', 'Crimson', 'Jovian', 'Gatling'];
const ground = {
  kind: 'ground',
  tick: 0,
  height: 0,
  crouch: 0,
  impact: 0,
  armed: true,
  ledge: 0,
  low: false,
  charge: 1,
} as const;
const base = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, bob: 0 };
const rest = {
  p: base,
  gun: 'Dorset',
  aim: 0,
  action: 'idle',
  act: 0,
  t: 0,
  sprint: false,
  step: 'pad',
  ammo: {},
} as const;

test('the grip faces the landing through stow, lift and draw while the camera turns independently', () => {
  for (const [kind, duration] of [
    ['mantle', 30],
    ['climb', 50],
  ] as const) {
    for (let d = 0; d < 8; ++d) {
      const a = (d * Math.PI) / 4;
      const from = [7, 0, -94] as const;
      const to = [7 + Math.sin(a), 1.2, -94 + Math.cos(a)] as const;
      for (let tick = 0; tick < duration; ++tick) {
        const motion = { ...ground, kind, tick, from, to };
        const run = { ...rest, p: { ...base, x: to[0], z: to[2], yaw: tick / 3, motion } };
        const camera = tick % 8;
        const frame = fieldFrame(run, (camera * Math.PI) / 4, false);
        const expected = (d + camera) % 8;
        assert.equal(frame.dir, expected);
        for (const frames of [36, 64]) {
          const pose = travelPose({ frames: () => frames }, frame, run, false);
          assert.equal(pose?.clip, kind);
          assert.equal(pose?.dir, expected);
        }
      }
    }
  }
});

if (stage) {
  const atlas = travelAtlas(
    new Uint8Array(inflateSync(readFileSync(join(stage, ART['mission/crew/travel'][0])))).buffer,
  );
  const get = (
    gun: Gun | null,
    m: Partial<NonNullable<Run['p']['motion']>>,
    state: Partial<Pick<Run, 'action' | 'aim' | 'act'>> = {},
    player: Partial<typeof base> = {},
    lowering = false,
  ) => {
    const run = { ...rest, gun, ...state, p: { ...base, ...player, motion: { ...ground, ...m } } };
    const pose = travelPose(atlas, fieldFrame(run, 0, false), run, false, lowering);
    if (pose) assert.ok(pose.index >= 0 && pose.index < atlas.frames(gun, pose.clip));
    return pose;
  };
  test('the original standing and low transfers bracket the exact hand-off to frag and beacon', () => {
    for (const gun of ['Crimson', 'Jovian', 'Gatling'] as const) {
      for (const low of [false, true]) {
        const m = { low, crouch: Number(low) };
        const stow = low ? 'lowStow' : 'stow';
        const draw = low ? 'lowDraw' : 'draw';
        assert.equal(atlas.frames(gun, stow), 14);
        assert.equal(atlas.frames(gun, draw), 14);
        assert.deepEqual(get(gun, m, { action: 'equip', act: 0 }, { vx: 2 }), { gun, clip: draw, dir: 4, index: 0 });
        assert.equal(get(gun, m, { action: 'equip', act: 0.199 })!.index, 13);
        assert.equal(get(gun, m, { action: 'equip', act: 0.2 })?.clip, low ? 'low' : undefined);
        for (const action of ['throw', 'frag'] as const) {
          const recover = action === 'throw' ? 0.98 : 0.92;
          const at = (act: number) => get(gun, m, { action, act });
          assert.deepEqual(at(0), { gun, clip: stow, dir: 4, index: 0 });
          assert.deepEqual(at(0.159), { gun, clip: stow, dir: 4, index: 13 });
          assert.equal(at(0.16), undefined);
          assert.equal(at(recover - 0.001), undefined);
          assert.deepEqual(at(recover), { gun, clip: draw, dir: 4, index: 0 });
          assert.equal(at(recover + 0.199)!.index, 13);
          assert.equal(at(recover + 0.2)?.clip, low ? 'low' : undefined);
        }
      }
    }
    for (const gun of ['Dorset', 'Saturnian', null] as const) {
      assert.equal(atlas.frames(gun, 'draw'), 0);
      assert.equal(get(gun, {}, { action: 'equip' }), undefined);
      assert.equal(get(gun, { low: true, crouch: 1 }, { action: 'frag' })!.clip, 'low');
    }
  });
  test('lowering uses the forward walking release while raising uses the forward sight lift', () => {
    const m = { low: true, crouch: 1 };
    for (const gun of armed) {
      for (const moving of [false, true]) {
        const player = moving ? { vx: 2 } : {};
        for (let i = 1; i < 6; ++i) {
          const up = get(gun, m, { aim: i / 6 }, player);
          const down = get(gun, m, { aim: 1 - i / 6 }, player, true);
          assert.deepEqual(up, { gun, clip: moving ? 'walkRaise' : 'aim', dir: 4, index: i });
          assert.deepEqual(down, { gun, clip: moving ? 'walkLower' : 'release', dir: 4, index: i });
        }
      }
    }
  });
  test('the room drives the entire 20-step crouch in all directions with or without a gun', () => {
    for (const gun of [...armed, null]) {
      assert.equal(get(gun, {}), undefined);
      assert.equal(get(gun, { crouch: 0.3, low: true })!.clip, 'crouch');
      assert.equal(get(gun, { crouch: 0.3, low: false })!.clip, 'stand');
      assert.equal(get(gun, { crouch: 1, low: true })!.clip, 'low');
      for (let d = 0; d < 8; d++)
        for (let index = 0; index < 20; index++) {
          const a = (d * Math.PI) / 4;
          const p = { vx: Math.sin(a), vz: Math.cos(a), bob: 2.35 * 1.2 * scale * (index + 0.25) };
          const low = { crouch: 1, low: true };
          assert.deepEqual(get(gun, low, {}, p), { gun, clip: 'creep', dir: d, index });
          if (gun) assert.deepEqual(get(gun, low, { aim: 1 }, p), { gun, clip: 'aimWalk', dir: 4, index });
        }
    }
  });
  test('a shot or reload stays on the corresponding low weapon track', () => {
    for (const gun of armed) {
      const low = { crouch: 1, low: true };
      for (const [action, clip] of [
        ['fire', 'fire'],
        ['reload', 'reload'],
      ] as const) {
        const state = get(gun, low, { action, act: 0.06 })!;
        assert.equal(state.clip, clip);
        assert.equal(state.gun, gun);
        const [x, y] = atlas.socket(gun, state.clip, state.dir, state.index);
        assert.ok(x > 0 && x < 96 && y > 0 && y < 80);
      }
      assert.equal(get(gun, low, { action: 'fire', act: 0.06 }, { vz: -1 })!.clip, 'aimWalkFire');
    }
  });
  test('slide, jump, boost and ledge transfers stay on their original tracks through every room tick', () => {
    for (const gun of [...armed, null]) {
      for (const [kind, n] of [
        ['jump', 36],
        ['boost', 51],
        ['slide', 75],
        ['mantle', 30],
        ['climb', 50],
      ] as const) {
        let first = -1,
          last = -1;
        for (let tick = 0; tick < n; tick++) {
          const pose = get(gun, { kind, tick })!;
          assert.equal(pose.clip, kind);
          if (!tick) first = pose.index;
          assert.ok(pose.index >= last);
          last = pose.index;
        }
        assert.ok(last - first >= 10);
      }
    }
  });
}
