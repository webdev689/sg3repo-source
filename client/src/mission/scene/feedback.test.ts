import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Host, Player, Volley } from '../run.ts';
import { escape, lockAdvice } from './bulwark.ts';
import { confirmed, injuries, swipes } from './signals.ts';
import { lockBounds } from './warning.ts';

const player = { x: 0, z: -60, yaw: 0, stam: 90, vx: 0, vz: 0 } as Player;

test('hit confirmation follows the exact round even when the shoulder trail survives a later hit', () => {
  const boss = { kind: 'bulwark', echo: [{ born: 1, was: 16 }, null, null] } as Host;
  const event = { t: 1.1, hit: 1 - 5.2 * 0.1, host: [boss], hitKind: 'hit' as const };
  assert.equal(confirmed(event), 'weak');
  boss.shattered = 1;
  assert.equal(confirmed(event), 'break');
  assert.equal(confirmed({ ...event, t: event.t + 1 / 60 }), 'hit');
  assert.equal(confirmed({ ...event, hitKind: 'guard' }), 'guard');
  assert.equal(confirmed({ ...event, hitKind: 'kill' }), 'kill');
  assert.equal(confirmed({ ...event, hit: 0 }), '');
});

test('damage arcs rotate with the view, merge across the rear seam and exclude expired damage', () => {
  const event = {
    p: player,
    t: 2,
    hurt: 1,
    from: 0.5,
    incoming: [
      { born: 1, bearing: 0, loss: 55 },
      { born: 1.7, bearing: 3.1, loss: 4.4 },
      { born: 1.9, bearing: -3, loss: 6.2 },
      { born: 2, bearing: Math.PI / 2, loss: 7 },
    ],
  };
  const report = injuries(event);
  assert.equal(report.loss, 17.6);
  assert.equal(report.marks.length, 2);
  assert.equal(report.marks[0]!.yaw, -3);
  const turned = injuries({ ...event, p: { ...player, yaw: Math.PI / 2 } });
  assert.deepEqual(turned.marks[1], { yaw: 0, power: 1 });
  assert.deepEqual(injuries({ ...event, hurt: 0 }), { loss: 0, marks: [] });
});

test('a swipe predicts the first live blow from a bearing, respecting cover and enemy reach', () => {
  const bite = { kind: 'skitter', x: 0, z: -61, hp: 3, t: 8, age: 0.1, status: 'attack' } as Host;
  const urgent = { ...bite, age: 0.3 };
  const husk = { ...bite, kind: 'husk' as const, x: -2, z: -60 };
  const crowd = [bite, urgent, husk, { ...bite, x: 1.8, z: -60 }, { ...husk, z: -63 }];
  const cues = swipes(player, crowd, () => false);
  assert.equal(cues.length, 2);
  assert.equal(cues[0]!.progress, 0.3 / 0.45);
  assert.equal(cues[1]!.yaw, -Math.PI / 2);
  assert.equal(swipes(player, crowd, (enemy) => enemy.kind === 'husk').length, 1);
  for (const change of [{ age: 0.45 }, { dealt: true }, { hp: 0 }, { t: -0.01 }]) {
    assert.equal(swipes(player, [{ ...bite, ...change }], () => false).length, 0);
  }
});

const point = { x: 0, z: -60 };
const strike: Volley = { radius: 1.8, power: 13, start: 0, finish: 1.5, phase: 0, tracks: [[point, point]] };

test('the floor decal contains every lock and its outline, including zero-length strike discs', () => {
  const samples: Volley[] = [
    strike,
    {
      ...strike,
      tracks: [
        ...strike.tracks,
        [
          { x: 4, z: -66 },
          { x: -8, z: -61 },
        ],
      ],
    },
  ];
  for (const volley of samples) {
    const { x, z, size } = lockBounds(volley);
    for (const p of volley.tracks.flat()) {
      const r = volley.radius + 0.21;
      assert.ok(p.x - r >= x && p.x + r <= x + size);
      assert.ok(p.z - r >= z && p.z + r <= z + size);
    }
  }
});

test('the movement guide points away from the wall and avoids escaping one lane into another', () => {
  const wall = { x: 7.4, z: -60 };
  assert.equal(escape({ ...strike, tracks: [[wall, wall]] }, { ...player, ...wall }, 1, false), -Math.PI / 2);
  const cross: Volley = {
    ...strike,
    radius: 1,
    phase: 5,
    tracks: [
      [
        { x: 0, z: -64 },
        { x: 0, z: -56 },
      ],
      [
        { x: -4, z: -60 },
        { x: 4, z: -60 },
      ],
    ],
  };
  assert.equal(escape(cross, player, 1, false), 0.75 * Math.PI);
  assert.equal(escape({ ...cross, radius: 2 }, player, 1, false), null);
});

test('a sidestep cue requires enough time to move out of the strike at the current pace', () => {
  assert.equal(escape(strike, player, 0.6, false), Math.PI / 2);
  assert.equal(escape(strike, player, 0.6, true), null);
  assert.equal(escape(strike, player, 0.3, false), null);
  assert.equal(escape(strike, { ...player, vx: -3.95 }, 0.5, false), -Math.PI / 2);
});

test('a jump that will land before a low wave connects never confirms clear', () => {
  const wave = { ...strike, phase: 3 };
  const check = (tick: number) =>
    lockAdvice(wave, { ...player, motion: { kind: 'jump', height: 0.7, tick } } as Player, 1.1, 'JUMP');
  assert.equal(check(7).safe, true);
  assert.equal(check(15).safe, false);
  assert.equal(check(15).action, 'MOVE');
});

test('a boosted pilot can clear a low wave and a bite, but falling back through range restores both warnings', () => {
  const event = { ...strike, phase: 3 };
  const skitter = { kind: 'skitter', t: 1, age: 0.25, status: 'attack', hp: 1, x: 0, z: -61 } as Host;
  const volley = (velocity: number) => {
    const above = { ...player, motion: { kind: 'boost', height: 1.21, tick: 12, velocity } } as Player;
    return [lockAdvice(event, above, 1.3, 'JUMP').safe, swipes(above, [skitter], () => false).length];
  };
  assert.deepEqual(volley(0), [true, 0]);
  assert.deepEqual(volley(-4.4), [false, 1]);
});
