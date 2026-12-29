import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flownFile } from './missionWords.ts';

test('a Company brings the purchased Boost pack call and leaves a legacy relay pack behind', () => {
  const brought = ['gatling', 'supply', 'artillery', 'boost'];
  const ordnance = { boost: 4 };
  const down = flownFile({ alias: 'Kestrel', starter: 'Crimson', boostPack: true, intro: { brought, ordnance } });
  assert.ok(!('boostPack' in down));
  assert.deepEqual(down['intro'], {
    seed: 0,
    vessel: 'Iron Vow',
    livery: 0,
    commander: true,
    rack: 0,
    ordnance,
    brought,
  });
});
