import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deedsAt, type MissionResult } from '../../shared/crew/missionDeeds.ts';
import type { Job } from '../../shared/crew/titleTasks.ts';
import { RELAY_POST, type Planned } from '../../shared/rooms/rally.ts';
import { After } from '../../shared/war/aftermath.ts';
import { returnedPay } from '../accounts/commandReturns.ts';
import { payOf } from './missionPay.ts';

const region = 'kestrel/high-kite';
const base = { at: region, drop: null, day: 20000, won: 0, level: 4, cause: null } as const;
const team = [
  { seat: 0, id: 's1-1', held: null, name: 'Ada', call: 'Shale' },
  { seat: -3, id: 's1-1', held: null, name: 'Ben', call: 'Mercer', relief: 'p150', cargoKeys: [] },
];
const receipt = { id: 'mission-receipt', at: 1_766_600_000_000 };
const went = { alias: 'Ada', seed: 0, began: receipt.at - 60000, until: receipt.at };

// Submit one terminal state through the shared calculation and the two live payment paths.
// Even a shared victory cannot transfer the other seat's combat record.
function compare(planned: Planned, flags: Partial<MissionResult>, expected: Job[]) {
  const won = flags.won ?? true;
  const result: MissionResult = {
    primary: true,
    alloy: 0,
    shards: 0,
    won,
    team: team.map((_member, pad) => ({
      status: won ? 'standing' : 'left',
      maxHp: 100,
      damage: won ? 0 : 100,
      downs: won ? 0 : 1,
      kills: pad === 0 ? 8 : 3,
      lastStand: pad === 1,
      cause: '',
      rescued: pad === 1 && won ? [0] : [],
    })),
    cargo: team.map(() => ({ deployed: [], items: [] })),
    ...flags,
  };
  const paid = payOf({ planned, team, result, ended: true }, { seat: 0, there: true, went }, receipt);
  const visit = returnedPay('p150', 1, paid.sortie, paid.reliefPay, paid.deeds);
  const host = deedsAt(planned, team, result, 0);
  const guest = deedsAt(planned, team, result, -3);
  const facts = { kind: planned.kind, level: 4, region, won, home: won, jobs: expected };
  assert.deepEqual(host, { ...facts, kills: 8, rescues: 0, stands: 0 });
  assert.deepEqual(guest, { ...facts, kills: 3, rescues: Number(won), stands: Number(won) });
  assert.deepEqual(paid.deeds, host);
  assert.deepEqual(visit?.deeds, guest);
}

test('a marked kill counts on a failed operation but engineers need a successful extraction', () => {
  const open = { ...base, kind: 'open' } as const;
  compare(open, { targetKilled: true, engineers: true }, ['target', 'engineers']);
  compare(open, { targetKilled: true, engineers: true, won: false, primary: false }, ['target']);
  compare(open, { engineers: true, won: false }, []);
  compare(open, { targetKilled: false, engineers: true }, ['engineers']);
  compare(open, {}, []);
});

test('an expedition must extract with the recording or restored power to earn the corresponding job', () => {
  const expedition = { ...base, kind: 'expedition' } as const;
  compare(expedition, { powered: true, recorder: true }, ['recorder', 'power']);
  compare(expedition, { powered: true }, ['power']);
  compare(expedition, { recorder: true }, ['recorder']);
  compare(expedition, { powered: true, recorder: true, won: false }, []);
  compare(expedition, { targetKilled: true, engineers: true }, []);
});

test('a defense reclaims only the outbreak active at launch and requires a completed primary', () => {
  const field = { region: 'contested', ours: 'Jovian', after: After.infested } as const;
  const outbreak = { front: 7, sides: null, field } as const;
  const hold = { ...base, kind: 'hold', cause: { ...outbreak, revision: 3 } } as const;
  compare(hold, {}, ['reclaimed']);
  compare(hold, { won: false }, ['reclaimed']);
  compare(hold, { won: false, primary: false, machineLost: true }, []);
  compare({ ...hold, cause: outbreak }, {}, []);
  compare({ ...hold, cause: { ...hold.cause, field: { ...field, after: 0 } } }, {}, []);
});

test('fleet support, final post control and a victory gate the two conquest jobs independently', () => {
  const fleet = { hour: 10, job: 'raid', faction: 'Jovian', region, front: 8, ends: 16, ours: 0, theirs: 0 } as const;
  const sides = { ours: 'Jovian', theirs: 'Crimson', attacks: true, garrison: null } as const;
  const conquest = { ...base, kind: 'conquest', cause: { front: 8, sides: { ...sides, fleet } } } as const;
  compare(conquest, { heldPosts: 31 }, ['relay', 'posts']);
  compare(conquest, { heldPosts: 1 << RELAY_POST }, ['relay']);
  compare({ ...conquest, cause: { front: 8, sides } }, { heldPosts: 31 }, ['posts']);
  compare(conquest, { heldPosts: 31, won: false }, []);
  compare(conquest, {}, []);
  for (const heldPosts of [0, 27, -1, 32, 4.5]) compare(conquest, { heldPosts }, []);
});
