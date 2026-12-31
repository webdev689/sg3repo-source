import assert from 'node:assert/strict';
import { test } from 'node:test';
import { biggest, fireMission, wayOut } from './strikeCue.ts';
import { BOMB, OPENS, PIECE } from '../ordnance/clock.ts';
import { exposed } from '../ordnance/observer.ts';
import { STRIKE_AT } from '../render/strikeGround.ts';
import { lay, marked, standing } from '../ordnance/warnings.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { Host, Run } from '../run.ts';

test('hostile calls warn from release until impact and allied calls never tell the squad to flee', () => {
  const shot = {
    slot: PIECE.artillery,
    age: 0,
    army: 'theirs',
    observer: 21,
    anothers: true,
    x: 100,
    y: 2,
    z: 12,
    yaw: 0,
    seed: 157,
  } as const;
  const player = { x: 98, z: 12 };
  assert.deepEqual(wayOut(shot, player), [-1, 0]);
  assert.equal(fireMission(shot)?.left, BOMB.hits);
  assert.equal(wayOut({ ...shot, army: 'ours' }, player), null);
  assert.equal(wayOut({ ...shot, age: BOMB.hits }, player), null);
  const rail = {
    ...shot,
    slot: PIECE.railcannon,
    rounds: [{ ...shot, at: OPENS[PIECE.railcannon]!, gun: 0, salvo: 0 }],
  };
  assert.deepEqual(wayOut(rail, player), [-1, 0]);
  assert.equal(fireMission(rail)?.radius, 4);
  assert.equal(fireMission({ ...rail, age: rail.rounds[0]!.at }), undefined);
});

test('the escape arrow and clock pick the first dangerous impact and advance at touchdown', () => {
  const rounds = [
    { x: 8, z: 0, gun: 0, at: 9.84, salvo: 0 },
    { x: 1, z: 0, gun: 1, at: 10.84, salvo: 0, foot: [-3, 3, 0] as const },
    { x: 0, z: 5, gun: 2, at: 11.84, salvo: 0 },
  ];
  const salvo = {
    slot: PIECE.barrage,
    x: 0,
    y: 0,
    z: 0,
    age: 9,
    yaw: 0,
    seed: 110,
    army: 'theirs',
    salvos: 1,
    rounds,
  } as const;
  const player = { x: -12, z: 0 };
  assert.deepEqual(wayOut(salvo, player), [-1, 0]);
  assert.equal(fireMission(salvo)?.x, 8);
  assert.equal(fireMission(salvo, player)?.x, -3);
  assert.equal(fireMission(salvo, player)?.left, 10.84 - 9);
  assert.match(fireMission({ ...salvo, age: 9.84 })!.label, /2\/3/);
  assert.equal(wayOut({ ...salvo, age: 10.84 }, player), null);
  assert.equal(wayOut({ ...salvo, army: 'ours' }, player), null);
  assert.equal(fireMission({ ...salvo, age: 11.84 }), undefined);
});

test('a shell can catch the end of a turning hull while its pilot and the next shell are clear', () => {
  const car = { id: 4, frame: 'panther', x: 14, y: 0, z: 0, yaw: Math.PI / 2, wrecked: null } as VehicleState;
  const work = {
    slot: PIECE.barrage,
    x: 2,
    y: 0,
    z: 0,
    reach: 9,
    age: 9,
    yaw: 0,
    seed: 3,
    army: 'theirs',
    rounds: [
      { x: -5, z: 0, gun: 0, at: 9.84, salvo: 0 },
      { x: 3, z: 0, gun: 1, at: 10.84, salvo: 0, foot: [0, 1, 0] },
    ],
  } as const;
  const run = { p: { x: 14, y: 1, z: 0 }, vehicles: [car], ride: { id: 4 }, works: [work] };
  const driver = exposed(run);
  assert.equal(wayOut(work, run.p), null);
  assert.deepEqual(wayOut(work, driver), [1, 0]);
  assert.equal(wayOut(work, exposed({ ...run, vehicles: [{ ...car, yaw: 0 }] })), null);
  assert.equal(wayOut(work, exposed({ ...run, vehicles: [{ ...car, wrecked: 1 }] })), null);
  assert.equal(wayOut(work, exposed({ ...run, vehicles: [{ ...car, y: 15 }] })), null);
  assert.equal(wayOut({ ...work, army: 'ours' }, driver), null);
  const call = fireMission(work, driver)!;
  const mark = marked(run as unknown as Run, () => 0)[0]!;
  assert.match(call.label, /2\/3/);
  assert.deepEqual(mark.at, [0, 1, 0]);
  assert.equal(mark.reach, 12);
  assert.equal(mark.close, 1 - call.progress);
  const ally = { ...work, slot: PIECE.artillery, army: 'ours', x: 13, age: 1 } as const;
  const crowded = { ...run, works: [work, ally, ally, ally, ally] } as unknown as Run;
  const uniform = new Float32Array(STRIKE_AT.shock);
  lay(
    uniform,
    marked(crowded, () => 0),
  );
  assert.deepEqual(
    [3, 7, 11, 15].map((i) => uniform[STRIKE_AT.marks + i]),
    [4, 4, 4, 2],
  );
});

test('observer rail warnings use the actual slug footprint and roof, without commander knockback', () => {
  const shot = { slot: PIECE.railcannon, age: 2, x: 9, y: 0, z: 0, army: 'theirs', yaw: 0, seed: 1 } as const;
  const round = { x: 9, z: 0, at: 2.64, gun: 0, salvo: 0, foot: [1, 0, 0] } as const;
  const player = { x: 0, y: 1, z: 0 };
  assert.equal(wayOut(shot, player), null);
  assert.deepEqual(wayOut({ ...shot, rounds: [round] }, player), [-1, 0]);
  assert.equal(wayOut({ ...shot, rounds: [{ ...round, foot: [1, 12, 0] }] }, player), null);
});

test('rail locks compare live hostile vehicles with troops by full hull strength, then distance', () => {
  const target = { x: 0, z: 0 };
  const soldier = { id: 1, x: 1, z: 0, appearance: 1, kind: 'soldier', full: 20, hp: 20 } as Host;
  const mech = { id: 2, x: 9, z: 0, frame: 'mastiff', hostile: true, full: 460, hp: 1, wrecked: null } as VehicleState;
  const none = [
    { ...mech, hostile: undefined },
    { ...mech, hp: 0 },
    { ...mech, wrecked: 0 },
    { ...mech, x: 11 },
  ] as VehicleState[];
  assert.equal(biggest([soldier], target, 10, none), soldier);
  assert.equal(biggest([soldier], target, 10, [...none, mech]), mech);
  const tank = { ...mech, id: 3, frame: 'meerkat', full: 680, x: 10 } as const;
  assert.equal(biggest([soldier], target, 10, [mech, tank]), tank);
  assert.equal(biggest([soldier], target, 10, [{ ...mech, x: 10 }, mech]), mech);
});

test('a jet that keeps its bomb to spare a friend flies on without a warning or a beacon', () => {
  const pose = { at: [0, 60, 4], right: [-1, 0, 0], up: [0, 1, 0], nose: [0, 0, -1] } as const;
  const falls: StrikeWork = {
    ...{ slot: PIECE.artillery, anothers: true, age: 2.5, x: 0, y: 0, z: 0, yaw: 0, seed: 1 },
    bomber: { ...pose, release: [0, 58, 4] },
  };
  const kept: StrikeWork = { ...falls, bomber: pose };
  const near = { x: 1, y: 0, z: 0 };
  const marks = (work: StrikeWork) => marked({ p: near, works: [work] } as unknown as Run, () => 0).length;
  assert.deepEqual([!!wayOut(falls, near), marks(falls), standing(falls)], [true, 1, true]);
  assert.deepEqual([!!wayOut(kept, near), marks(kept), standing(kept)], [false, 0, false]);
});
