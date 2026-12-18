import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Host, Spot } from '../run.ts';
import * as S from './shared.ts';

test('the helpers hold, mix, wrap and ease as logic.js does', () => {
  assert.equal(S.clamp(-1), 0);
  assert.equal(S.clamp(3, -2, 2.5), 2.5);
  assert.equal(S.mix(2, 6, 0.25), 3);
  const angles: [number, number][] = [
    [9.42477796076938, 3.1415926535897927],
    [4, -2.2831853071795867],
    [-0.5, -0.5],
    [7, 0.7168146928204135],
  ];
  const eases: [number, number][] = [
    [-1, 0],
    [0.25, 0.15625],
    [0.5, 0.5],
    [0.9, 0.972],
    [2, 1],
  ];
  for (const [x, want] of angles) assert.equal(S.angle(x), want);
  for (const [x, want] of eases) assert.equal(S.ease(x), want);
  assert.deepEqual([0, 1, 5, 7].map(S.stampMask), [0, 1, 2, 3]);
});

const host = (fields: object) =>
  ({
    kind: 'bulwark',
    x: 0,
    z: -70,
    id: 1,
    t: 0,
    appearance: 1,
    hp: 60,
    full: 60,
    status: 'walk',
    age: 0.7,
    hurt: 0,
    cool: 0,
    mask: 0,
    parts: [6, 6, 9],
    round: 0,
    wind: 0,
    dealt: false,
    ...fields,
  }) as unknown as Host;

// The boss's pose, a part's echo and a distance to an area, as logic.js gives them.
const poses: [object, number, [string, number]][] = [
  [{}, 1, ['walk', 0.7]],
  [{ hp: 0, age: 0.4 }, 1, ['death', 0.4]],
  [{ status: 'attack', age: 0.3 }, 1, ['attack', 0.3]],
  [
    { wind: 1, volley: { tracks: [], phase: 0, radius: 2, power: 1, start: 3, finish: 5.2 } },
    4.1,
    ['windup', 0.5028571428571427],
  ],
  [{ hurt: 0.1 }, 1, ['hit', 0.10500000000000001]],
  [{ hp: 0, age: 0.4, firstBreak: 1 }, 1, ['deathR', 0.4]],
  [{ hurt: 0.1, rage: { born: 3.9, end: 5.5 } }, 4.1, ['rage', 0.19999999999999973]],
  [{ hurt: 0.1, rage: { born: 3.9, end: 5.5 } }, 5.5, ['hit', 0.10500000000000001]],
];
const echoes: [number, number][] = [
  [2, 3],
  [2.2, 3.669110082304529],
  [2.4, 5.842463991769547],
  [2.6, 6],
];
const areas: [Spot, Spot, Spot, number][] = [
  [{ x: 0, z: 0 }, { x: 1, z: 2 }, { x: -3, z: 4.5 }, 2.23606797749979],
  [{ x: 2, z: -1 }, { x: 0, z: 0 }, { x: 1, z: 2 }, 2.23606797749979],
];

test('the boss poses, echoes its parts and measures areas as logic.js does', () => {
  for (const [fields, t, want] of poses) assert.deepEqual(S.bulwarkPose(host(fields), t), want);
  const echoing = host({ echo: [null, { was: 3, born: 2 }] });
  for (const [t, want] of echoes) assert.equal(S.vitalEcho(echoing, 1, t), want);
  assert.equal(S.vitalEcho(echoing, 0, 2), 6);
  for (const [p, a, b, want] of areas) assert.equal(S.areaDist(p, a, b), want);
});

test('the tables are the ones the drawing reads', () => {
  assert.equal(Object.keys(S.phases).length, 28);
  assert.ok(S.manual.every((s) => s in S.phases));
  assert.ok(S.checkpoints.every((s) => s in S.phases));
  assert.equal(S.stores.length, 11);
  assert.deepEqual(S.stores[0], { x: -1.89, z: -20, id: 0, type: 'cell', out: false });
  assert.deepEqual(S.stores[10], { x: 4.32, z: -98.75, id: 10, type: 'aid', out: true });
  assert.deepEqual(
    S.lostTeam.map((m) => m.id),
    [1, 2, 3],
  );
  assert.ok(S.fragSteps.every((s) => S.combatSteps.includes(s)));
  assert.deepEqual(S.fragClock, { release: 0.62, recover: 1.12, fuse: 1.48, end: 3.68 });
});
