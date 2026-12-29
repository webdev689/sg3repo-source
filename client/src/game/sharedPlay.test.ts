import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Start } from '../../../shared/rooms/rally.ts';
import type { SharedMission } from '../rules/company.ts';
import { together } from './sharedPlay.ts';
import { fileOf, runAt } from './shellForTests.ts';

test('a Company sees the pack on the current soldier, independent of the local intro save', () => {
  const start = { soldiers: [], names: ['Pilot', 'Rook'], planned: { level: 2 } } as unknown as Start;
  const link = { lands() {}, tick() {} };
  let worn = false;
  const rules = {
    state: () => runAt('operation', { profile: fileOf(worn ? { boostPack: true } : {}) }),
  } as SharedMission;
  for (const boostPack of [true, false]) {
    const file = fileOf({ alias: 'Rook', boostPack });
    const play = together(link, rules, start, 1, file);
    for (worn of [false, true, false]) {
      assert.equal(!!play.state().profile.boostPack, worn);
      assert.equal(play.state().profile.alias, 'Rook');
      assert.equal(file.boostPack, boostPack);
    }
  }
});
