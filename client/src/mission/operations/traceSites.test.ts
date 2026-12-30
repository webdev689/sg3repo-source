import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planExpedition } from './expeditionPlan.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { lookout } from './shiftVistas.ts';
import { traceSites } from './traceSites.ts';

test('two clear wall mounts per landing, in two rooms, off the works wall, the window and the doorways', () => {
  for (let seed = 1; seed <= 270; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const sites = traceSites(plan);
    assert.deepEqual(
      sites.map((s) => s.type),
      ['trace', 'keepsake'],
      String(seed),
    );
    assert.notEqual(sites[0]!.room, sites[1]!.room);
    for (const s of sites) {
      assert.notEqual(s.side, lookout(s.room, plan));
      assert.notEqual(s.side, evidenceWall(s.room));
      assert.ok(!s.room.crossing);
      assert.ok(!s.room.opens.includes(s.side) || Math.abs(s.u) >= 7.7);
    }
  }
});
