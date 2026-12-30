import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldLook } from '../../../../shared/crew/portrait.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { Rig } from '../crew/native.ts';
import { compose } from '../field/pantherRig.ts';
import type { Profile, Run } from '../run.ts';
import { COLUMN, wheelLean, wheelTurn } from './cabin.ts';
import { pantherCrew } from './pantherCrew.ts';
import { sitting } from './seatedSoldier.ts';

const hull = (crew: number, arms = 'roof') => ({ id: 18, side: 'Dorset', roam: { crew, arms } }) as VehicleState;
const members = ['Jovian', 'Jovian', 'Dorset', 'Saturnian'].map((faction, i) => ({ seed: i * 1079 + 9, faction }));
const look = (i: number) => fieldLook(members[i]!.seed, members[i]!.faction);
const profile = { pilot: members[0] } as Profile;
const cabin = (state: object, mask = 15, arms?: string) =>
  pantherCrew({ members, ...state } as unknown as Run, profile, hull(mask, arms));

test('the occupied chair follows the deployed pad, including a different controlled member, a guest and an AI driver', () => {
  const state = {
    ride: { id: 18, chair: 'right' },
    squad: {
      me: 3,
      mates: [
        { slot: 1, seat: 0, aboard: 18, chair: 'gun' },
        { slot: 2, aboard: 18, chair: 'wheel' },
        { slot: 0, aboard: 18, chair: 'left' },
      ],
    },
  };
  const full = { right: look(3), gun: look(1), wheel: look(2), left: look(0) };
  assert.deepEqual(cabin(state), full);
  assert.deepEqual(cabin(state, 15, 'rack'), full);
  assert.deepEqual(cabin(state, 6), { gun: look(1), left: look(0) });
  state.squad.mates[0]!.chair = 'wheel';
  state.squad.mates[1]!.chair = 'gun';
  assert.deepEqual(cabin(state), { ...full, gun: look(2), wheel: look(1) });
  state.squad.mates[2]!.aboard = 21;
  assert.deepEqual(cabin(state, 4), {});
});

test('the room owns empty seats, relief handoff and independent army uniforms', () => {
  const relief = { front: { crews: [{ id: 18, order: 'escort', pad: null }] } };
  const seats = cabin(relief, 3);
  assert.equal(seats.wheel?.outfit, look(2).outfit);
  assert.equal(seats.gun?.outfit, look(2).outfit);
  assert.deepEqual(cabin(relief, 1, 'rack'), { wheel: seats.wheel });
  assert.deepEqual(cabin(relief, 0), {});
  assert.deepEqual(cabin({ front: { crews: [{ id: 18 }] } }, 0), {});
  const crew = { id: 18, side: 'theirs', pad: null, gear: hull(3).roam };
  const conquest = { armour: { crews: [crew] }, ours: 'Dorset', theirs: 'Saturnian' };
  const enemy = cabin({ conquest }, 3);
  assert.equal(enemy.wheel?.outfit, look(3).outfit);
  assert.equal(enemy.gun?.outfit, look(3).outfit);
  assert.deepEqual(enemy, cabin({ conquest }, 3));
  const ours = { ...conquest, armour: { crews: [{ ...crew, side: 'ours', pad: 1 }] } };
  assert.deepEqual(cabin({ conquest: ours }, 3), { wheel: seats.wheel, gun: look(1) });
  assert.deepEqual(cabin({ conquest: ours }, 1), { wheel: look(1) });
  const guest = { me: 0, mates: [{ slot: 1, chair: 'gun', aboard: 18 }] };
  assert.deepEqual(cabin({ conquest: ours, squad: guest }, 1), { wheel: look(1) });
  assert.deepEqual(cabin({ conquest: ours, squad: guest }, 3), { wheel: seats.wheel, gun: look(1) });
});

test('a legacy hull identifies a lone remaining occupant without guessing where a group sat', () => {
  const first = { slot: 3, aboard: 18 };
  assert.deepEqual(cabin({ squad: { me: 0, mates: [first] } }, 8), { right: look(3) });
  assert.deepEqual(cabin({ squad: { me: 0, mates: [first, { slot: 0, aboard: 18 }] } }, 12), {});
  assert.deepEqual(cabin({ ride: { id: 18, chair: 'wheel' }, members: [] }, 1), { wheel: look(0) });
});

test('the driving grip follows every wheel cell, with planted feet and breathing passengers', () => {
  const foot = { B: [0, 0, 0], foot: [] };
  const facing = Array(8).fill({ limbs: [foot, foot] });
  const rig = { bones: { walk: Array(10).fill(facing) } } as unknown as Rig;
  for (let side = 0; side < 8; side++) {
    const hands = new Set<string>();
    for (let k = -24; k <= 24; k++) {
      const axes = compose(wheelTurn(k / 24), wheelLean());
      const pose = sitting(rig, side, 0, { centre: COLUMN, axes });
      hands.add(JSON.stringify(pose.limbs.map((arm) => arm.hand)));
      for (const arm of pose.limbs) {
        assert.ok(arm.hand.every(Number.isFinite));
        assert.ok(arm.hand[2] > arm.P[2] && arm.P[2] > arm.E[2]);
      }
    }
    assert.equal(hands.size, 49);
    const rest = sitting(rig, side, 0),
      inhale = sitting(rig, side, 6);
    assert.deepEqual(rest.limbs[0].B, inhale.limbs[0].B);
    assert.notDeepEqual(rest.hp, inhale.hp);
  }
});
