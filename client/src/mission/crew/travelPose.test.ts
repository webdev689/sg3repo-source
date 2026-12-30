import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { missionFrom } from '../../rules/mission.ts';
import { jumpFrame } from '../arms/jump.ts';
import { feetAt } from '../scene/signals.ts';
import { rackRow } from './rack.ts';
import { bladeGrip, grabDuration, grip, horizon, windFrame } from '../arms/traversal.ts';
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

test('a range recruit raising a rifle before the first deployment can use the combat poses', () => {
  const run = { ...rest, action: 'equip' as const, p: { ...base, motion: ground } };
  const frame = fieldFrame(run, 0, false);
  assert.equal(travelPose(undefined, frame, run, false), undefined);
  assert.equal(travelPose({ frames: () => 4 }, frame, run, false)?.clip, 'draw');
});

test('actual jump inputs leave the deck at once and carry one clock through contact and recovery', () => {
  const wasm = new WebAssembly.Module(
    readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
  );
  for (const [kind, frames] of [
    ['jump', 24],
    ['boost', 34],
  ] as const) {
    const room = missionFrom(wasm);
    room.make(
      { version: 3, alias: 'Pilot', starter: 'Crimson', save: 'pad', boostPack: true },
      { assist: false, story: false, steady: false },
      1847,
    );
    room.tick({ acts: ['begin'] });
    for (let n = 0; n < 180 && room.state()?.step === 'crossing'; n++) room.tick();
    const snapshots = Array.from({ length: 140 }, (_, tick) => {
      room.tick(tick === 0 || (kind === 'boost' && tick === 6) ? { acts: ['jump'] } : {});
      return room.state()!.p;
    });
    assert.ok(snapshots[1]!.motion!.height > 0.1, 'the tick after the press is in the air');
    const contact = snapshots.findIndex((player) => player.motion!.kind === 'ground');
    const land = kind === 'jump' ? 17 : 26;
    if (kind === 'jump') assert.equal(contact, 36);
    for (const [tick, player] of snapshots.entries()) {
      const m = player.motion!;
      const clip = tick < 6 ? 'jump' : kind;
      assert.equal(m.kind, tick < contact ? clip : 'ground');
      const frame = jumpFrame(m);
      const settled = tick - contact;
      if (settled >= (frames - land) * 3) {
        assert.equal(frame, undefined);
        continue;
      }
      // Both start at the cel that leaves the deck; a boost that falls past its track holds the last cel in the air.
      const flown = 5 + Math.floor((tick - (clip === 'boost' ? 6 : 0)) / 3);
      assert.deepEqual(frame, {
        clip,
        index: settled < 0 ? Math.min(flown, land - 1) : land + Math.floor(settled / 3),
      });
      if (clip === 'jump') assert.equal(rackRow(clip, frame.index), 30 + frame.index);
      if (tick >= 6 && tick < contact) {
        const ahead = Math.min(12, contact - tick);
        assert.ok(Math.abs(feetAt(player, ahead / 60) - snapshots[tick + ahead]!.motion!.height) < 1e-8);
      }
    }
  }
});

test('body, Claret, horizon and exhaust share the prototype clock and wait for real contact', () => {
  // Traversal v5's FirstSheets manifest, sampled from compression through recovery.
  // Each row is [cel, grip x, grip y, horizon rows].
  const cues = {
    jump: [
      [0, 0, 0, 0],
      [2, -1, 3, -1],
      [5, 0, 3, 1],
      [9, -3, 14, 1],
      [11, -3, 11, 0],
      [16, 1, 6, -1],
      [17, 1, 6, -2],
      [19, -1, 11, 2],
      [23, 0, 0, 0],
    ],
    boost: [
      [0, 0, 0, 0],
      [2, -1, 4, -1],
      [4, 0, 2, 0],
      [5, -1, 6, 2],
      [8, -5, 19, 3],
      [15, -4, 16, 1],
      [18, -3, 17, 1],
      [19, -3, 16, 1],
      [25, 1, 7, -2],
      [26, 1, 8, -2],
      [28, -2, 15, 2],
      [33, 0, 0, 0],
    ],
  } as const;
  const atlas = { frames: () => 34 };
  const weapon = { gun: 'Crimson' as const, aim: rest.aim, action: rest.action };
  for (const kind of ['jump', 'boost'] as const) {
    const land = kind === 'jump' ? 17 : 26;
    for (const [cel, x, y, pitch] of cues[kind]) {
      for (let tick = 0; tick < 3; tick++) {
        const motion =
          cel < land
            ? { ...ground, kind, tick: cel * 3 + tick }
            : { ...ground, landing: kind, tick: (cel - land) * 3 + tick, impact: 0.45 };
        const run = { ...rest, ...weapon, p: { ...base, motion } };
        const hands = { ...weapon, motion };
        const pose = travelPose(atlas, fieldFrame(run, 0, false), run, false);
        assert.equal(pose?.clip, kind);
        assert.equal(pose?.index, cel);
        assert.deepEqual(grip(hands), [x, y]);
        assert.deepEqual(horizon(motion, false, 0), { pitch: Math.atan(pitch / 96), fov: 0 });
        assert.equal(windFrame(hands), kind === 'boost' && cel >= 4 && cel < 19 ? cel : null);
      }
    }
    const motion = { ...ground, kind, tick: 132 };
    const run = { ...rest, ...weapon, p: { ...base, motion } };
    const pose = travelPose(atlas, fieldFrame(run, 0, false), run, false);
    assert.equal(pose?.index, land - 1);
    assert.deepEqual(grip({ ...weapon, motion }), kind === 'jump' ? [1, 6] : [1, 7]);
  }
});

test('both views free the hands during a blade grab without drawing the stowed gun', () => {
  const blade = {
    drawn: true,
    ready: true,
    action: 'idle',
    p: 0,
    linkIn: false,
    linkOut: false,
    connected: false,
  } as const;
  for (const kind of ['mantle', 'climb'] as const) {
    const duration = grabDuration({ ...ground, kind });
    for (const gun of [...armed, 'Lobber', 'Flamethrower'] as const) {
      for (let tick = 0; tick < duration; tick++) {
        const motion = { ...ground, kind, tick };
        const run = { ...rest, gun, blade, p: { ...base, motion } };
        const hand = bladeGrip(motion);
        if (tick === 0 || tick === duration - 1) assert.equal(hand, 0);
        else if (tick >= 5 && tick <= duration - 6) assert.equal(hand, 1);
        else assert.ok(hand > 0 && hand < 1);
        const frame = fieldFrame(run, 0, false);
        const body = travelPose({ frames: () => 36 }, frame, run, false);
        assert.equal(body?.clip, kind);
        assert.equal(body?.gun, null);
        assert.equal(fieldFrame({ ...rest, gun, p: run.p }, 0, false).gun, gun);
      }
      assert.equal(fieldFrame({ ...rest, gun, blade, p: { ...base, motion: ground } }, 0, false).gun, gun);
    }
  }
  assert.equal(bladeGrip(ground), 0);
});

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
  test('the passive pack has a spine mount for each jump cel in every facing and livery', () => {
    const png = readFileSync(join(stage, ART['mission/crew/rack'][0]));
    assert.equal(png.readUInt32BE(16), 4 * 8 * 48);
    assert.equal(png.readUInt32BE(20), (rackRow('jump', 23) + 1) * 48);
    assert.equal(rackRow('idle', 0), 0);
    assert.equal(rackRow('walk', 11), 12);
    assert.equal(rackRow('sprint', 15), 28);
    assert.equal(rackRow('low', 0), 29);
  });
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
        ['jump', 51],
        ['boost', 78],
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
        if (kind === 'jump' || kind === 'boost') {
          assert.equal(first, 0);
          assert.equal(last, n / 3 - 1);
          const length = kind === 'jump' ? 24 : 34;
          assert.equal(atlas.frames(gun, kind), length);
          for (let tick = 0; tick < length * 3 - n; tick++) {
            const recovery: ReturnType<typeof get> = get(gun, { kind: 'ground', landing: kind, tick });
            assert.equal(recovery?.clip, kind);
            assert.equal(recovery?.index, Math.floor((n + tick) / 3));
          }
        }
      }
    }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
