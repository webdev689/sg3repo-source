import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Host, Volley } from '../run.ts';
import { guardianClock } from '../scene/bulwark.ts';
import { bulwarkTime } from '../scene/shared.ts';
import { indexAt } from './anim.ts';
import { GuardianBalance } from './guardianBalance.ts';
import { footPrint, handPrint } from './guardianDigits.ts';
import { localNode } from './guardianNodes.ts';
import { anticipate, guardianFlash, playback } from './guardianPlayback.ts';
import { pose } from './guardianPose.ts';
import { sculpt } from './guardianMesh.ts';
import { Sculpt, type V } from './guardianSculpt.ts';
const native: V[] = [
  [-48, 103, 29],
  [48, 103, 29],
  [0, 58, 35],
];
const sites: V[] = [
  [0.25, 0.65, 0.08],
  [0.75, 0.65, 0.08],
  [0.5, 0.37, 0.08],
];
const clip = { base: 0, duration: bulwarkTime.recover, count: 25, loop: false };
function cast(phase: number, tracks: Volley['tracks'] = []): Volley {
  return { tracks, phase, radius: 1.2, power: 29, start: 0, finish: 1.41 };
}
function testClock(phase: number, age: number) {
  const e = {
    age,
    hp: 120,
    status: 'attack',
    mask: 0,
    volley: cast(phase),
    dealt: age + 1e-9 >= bulwarkTime.contact,
  } as Host;
  const [action, ageSeconds] = guardianClock(e, 0);
  const frame = indexAt(clip, ageSeconds, 1e-9);
  return playback(e, { action, frame, time: frame / 24 });
}
test('the first dealt snapshot lands on cel nine even when a retimed release or a fractional lock skips it', () => {
  for (let phase = 0; phase < 6; phase++) {
    for (let ms = 0; ms < 450; ms++) assert.ok(testClock(phase, ms / 1000).frame < 9);
    for (const age of [0.45, 0.463, 0.483, 0.497]) assert.equal(testClock(phase, age).frame, 9);
    assert.equal(testClock(phase, 0.5).frame, 10);
    assert.equal(testClock(phase, 1.21).frame, 24);
  }
  const pen = new Sculpt();
  for (const age of [0.397, 0.497]) {
    const move = testClock(4, age);
    const m = sculpt(pen, { ...move, sites }, 'ravager', 0, 4, 0);
    assert.deepEqual([m.left, m.right, m.core], sites.map(localNode));
    for (const arm of m.arms) assert.equal(handPrint(m, arm)[1] === 0, age > 0.45);
  }
});
test('the charge lifts four feet and the damaged paw, then returns to the ground', () => {
  for (const form of ['bulwark', 'ravager'] as const)
    for (let mask = 0; mask < 4; mask++) {
      for (const age of [0.05, 0.15, 0.3, 0.38, 0.42, 0.45]) {
        const a = testClock(4, age);
        const m = pose('attack', a.time, mask, native, form, 4, 0, a.rush);
        for (const leg of m.legs) assert.equal(footPrint(m, leg)[1] > 0, age < 0.45);
        for (const arm of m.arms) assert.equal(handPrint(m, arm)[1] > 0, age < 0.45);
      }
    }
});
test('Sickle follows its hook through rotation, a clipped first lane and a broken shoulder', () => {
  const track = { action: 'windup', frame: 15, time: 1 };
  for (const bearing of [0, Math.PI / 2, -2.1])
    for (const side of [-1, 1]) {
      const target = { x: 7, z: -3 };
      function lane(x: number, z: number) {
        return [
          target,
          {
            x: 7 + x * Math.cos(bearing) + z * Math.sin(bearing),
            z: -3 + z * Math.cos(bearing) - x * Math.sin(bearing),
          },
        ] as const;
      }
      for (const edge of [lane(side * 4.3, -1.5), lane(-side * 2.8, 1.25)]) {
        const e = {
          form: 'ravager',
          bearing,
          age: 1,
          status: 'idle',
          mask: 0,
          volley: cast(1, [edge]),
          dealt: false,
        } as const;
        const { lead } = playback(e, track);
        assert.equal(lead, side);
        const m = pose(track.action, track.time, 0, native, e.form, 1, 0, 0, lead);
        assert.ok(Math.abs(m.arms.find((a) => a.s === side)!.wrist[0]) > 95);
        for (const mask of [1, 2]) assert.equal(playback({ ...e, mask }, track).lead, mask === 1 ? 1 : -1);
      }
    }
});
test('a moving hit or roar preserves the leg cycle while a stationary reaction stays put', () => {
  const pen = new Sculpt();
  for (const action of ['rage', 'hit'])
    for (const form of ['ravager', 'tyrant'] as const) {
      const e = {
        form,
        status: 'walk',
        age: 0.2,
        mask: 3,
        volley: null,
        dealt: true,
        travel: 1.3,
        stride: 3.12,
      } as const;
      const track = { action, time: 0.52, frame: 3 };
      const move = playback(e, track);
      const m = sculpt(pen, { ...move, sites }, form, 3, 0, move.travel);
      const walk = pose('walk', 0.56, 3, native, form, 0, move.travel);
      assert.deepEqual(
        m.legs.map((l) => l.ankle),
        walk.legs.map((l) => l.ankle),
      );
      const still = playback({ ...e, status: 'idle' }, track);
      const atRest = sculpt(pen, { ...still, sites }, form, 3, 0, 0);
      assert.ok(atRest.legs.every((l) => l.flight === 0));
      assert.deepEqual(m.head, atRest.head);
    }
});
test('a stationary recovery tick never spends stride or snaps to a mid-step pose', () => {
  const a = playback(
    { status: 'walk', stride: 0.56, age: 0, dealt: true, mask: 0, volley: null },
    { action: 'walk', time: 0.25, frame: 8 },
  );
  assert.equal(a.action, 'idle');
  const idle = pose(a.action, a.time, 0, native, 'bulwark'),
    end = pose('attack', 1, 0, native, 'bulwark', 3);
  assert.deepEqual(
    idle.legs.map((l) => l.ankle),
    end.legs.map((l) => l.ankle),
  );
});
test('a held footprint opposes a pivot and a rewind clears previous support', () => {
  const b = new GuardianBalance();
  const draw = (t: number, bearing: number) => {
    const m = pose('idle', 0, 0, native, 'bulwark');
    b.apply({ t, bearing, x: 1, z: 2 }, m);
    return m;
  };
  const a = draw(1, 0),
    next = draw(1.03, 0.07);
  for (const [i, l] of a.legs.entries()) {
    const [x, , z] = footPrint(next, next.legs[i]!);
    const old = footPrint(a, l);
    assert.ok(Math.abs(x * Math.cos(0.07) + z * Math.sin(0.07) - old[0]) < 1e-6);
    assert.ok(Math.abs(z * Math.cos(0.07) - x * Math.sin(0.07) - old[2]) < 1e-6);
  }
  assert.deepEqual(draw(0.1, 0).legs, a.legs);
});
test('the terminal flash decays even though the room freezes hurt on death', () => {
  const foe = { hp: 0, hurt: 0.16, age: 0 };
  assert.equal(guardianFlash(foe, false), 0.96);
  assert.equal(guardianFlash(foe, true), 0);
  assert.equal(guardianFlash({ ...foe, age: 0.08 }, false), 0.48);
  assert.equal(guardianFlash({ ...foe, age: 4.2 }, false), 0);
  assert.equal(guardianFlash({ ...foe, hp: 1, age: 3 }, false), 0.96);
});

test('expedition tells use four different arm movements and release before impact without moving a socket or foot', () => {
  const actions = new Set<string>();
  for (const form of ['bulwark', 'ravager', 'amalgamation', 'tyrant'] as const) {
    const graft = { x: 5, z: 1 };
    const volley = cast(0, [[{ x: 0, z: 1 }, graft]]);
    const e = { pursuit: 'hunt' as const, x: 0, z: 0, bearing: 0, graft, volley };
    for (const clip of ['windup', 'attack', 'death'] as const) {
      const rig = pose(clip, 0.5, 0, native, form);
      const before = structuredClone({ arms: rig.arms, head: rig.head, legs: rig.legs });
      anticipate(e, rig);
      assert.deepEqual([rig.left, rig.right, rig.core], native);
      assert.deepEqual(rig.legs, before.legs);
      if (clip === 'windup') {
        assert.notDeepEqual(rig.arms, before.arms);
        actions.add(JSON.stringify(rig.arms.map((a, i) => a.elbow.map((v, j) => v - before.arms[i]!.elbow[j]!))));
      } else {
        assert.deepEqual(rig.arms, before.arms);
        assert.deepEqual(rig.head, before.head);
      }
    }
  }
  assert.equal(actions.size, 4);
  const stalk = pose('walk', 0.31, 0, native, 'ravager');
  const feet = stalk.legs.map((leg) => footPrint(stalk, leg));
  const y = stalk.head[1];
  anticipate({ pursuit: 'stalk', x: 0, z: 0, volley: null }, stalk);
  assert.ok(stalk.head[1] < y);
  assert.deepEqual(
    stalk.legs.map((leg) => footPrint(stalk, leg)),
    feet,
  );
});
