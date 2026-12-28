import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footPrint, handPrint } from './guardianDigits.ts';
import { pose, type Anatomy } from './guardianPose.ts';
import type { V } from './guardianSculpt.ts';

const forms = ['bulwark', 'ravager', 'amalgamation', 'tyrant'] as const;
// Hold the damage sockets fixed to isolate the motion of the bones.
const sites: V[] = [
  [-48, 103, 29],
  [48, 103, 29],
  [0, 58, 35],
];
function landmarks(m: Anatomy) {
  return [
    m.head,
    m.skull(0, 0, 24),
    m.p(4, 100, -15),
    ...m.arms.flatMap((a) => [a.elbow, a.wrist, handPrint(m, a)]),
    ...m.legs.flatMap((l) => [l.knee, l.ankle, footPrint(m, l)]),
  ].flat();
}
function match(a: Anatomy, b: Anatomy) {
  const next = landmarks(b);
  landmarks(a).forEach((x, i) => assert.ok(Math.abs(x - next[i]!) < 1e-6, x + ' vs ' + next[i]));
}

test('each action has four distinct motion paths after subtracting the starting stance', () => {
  for (const action of ['idle', 'walk', 'windup', 'attack', 'rage', 'hit', 'death', 'deathR']) {
    const paths = new Set<string>();
    for (const form of forms) {
      const start = landmarks(pose(action, 0, 0, sites, form));
      const path = [0.125, 0.25, 0.375, 0.5, 0.75, 0.875].flatMap((t) =>
        landmarks(pose(action, t, 0, sites, form)).map((x, i) => Math.round(x - start[i]!)),
      );
      assert.ok(path.every(Number.isFinite) && path.some((x) => Math.abs(x) > 1), form + ' ' + action);
      paths.add(path.join(','));
    }
    assert.equal(paths.size, 4, action);
  }
});

test('the loops close, attacks start at the held tell and both falls come to rest', () => {
  for (const form of forms)
    for (let mask = 0; mask < 4; mask++) {
      for (const action of ['idle', 'walk'])
        match(pose(action, 0, mask, sites, form), pose(action, 1, mask, sites, form));
      for (let phase = 0; phase < 6; phase++) {
        match(pose('windup', 1, mask, sites, form, phase), pose('attack', 0, mask, sites, form, phase));
        match(pose('attack', 1, mask, sites, form, phase), pose('idle', 0, mask, sites, form));
      }
      for (const action of ['death', 'deathR'])
        match(pose(action, 79 / 83, mask, sites, form), pose(action, 1, mask, sites, form));
    }
});

test('two or more feet carry the weight while grounded claws and knuckles stay planted', () => {
  for (const form of forms)
    for (let mask = 0; mask < 4; mask++)
      for (const gait of [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const stride = ((2 * 172) / 4.6) * (1 - 0.64 * Math.abs(Math.sin(gait)));
        const planted = new Map<number, V>();
        // The room advances fractional strides during a sprint, sidestep or moving roar.
        for (let frame = 0; frame <= 32; frame += 0.25) {
          const t = frame / 32;
          const m = pose('walk', t, mask, sites, form, 0, gait);
          assert.ok(m.legs.filter((l) => !l.flight).length >= 2);
          const marks = [...m.legs.map((l) => footPrint(m, l)), ...m.arms.map((a) => handPrint(m, a))];
          const lift = [...m.legs.map((l) => l.flight), ...m.arms.map((a) => a.footfall)];
          marks.forEach(([x, y, z], i) => {
            if (lift[i]! > 0) {
              assert.ok(y > 0);
              planted.delete(i);
              return;
            }
            assert.equal(y, 0);
            const world: V = [x + t * stride * Math.sin(gait), y, z + t * stride * Math.cos(gait)];
            const last = planted.get(i);
            if (last) assert.ok(Math.hypot(world[0] - last[0], world[2] - last[2]) < 1e-6);
            planted.set(i, world);
          });
        }
      }
});
