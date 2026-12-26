import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterExtraction, fleetResult, type Orbit, relayLead, RUN_LIMIT, victor } from './fleet.ts';
import { HOUR_NOW, warWith } from './warForTests.ts';

test('every one-flight forecast agrees with the mission reducer and both sides of a watch', () => {
  const region = 'nacre/east-pier',
    attacker = 'Jovian',
    defender = 'Crimson';
  const war = warWith({ region, attacker, defender });
  const hour = HOUR_NOW;
  for (let raidRuns = 0; raidRuns <= RUN_LIMIT; raidRuns++) {
    for (let guardRuns = 0; guardRuns <= RUN_LIMIT; guardRuns++) {
      for (let raid = 0; raid <= Math.min(2, raidRuns); raid++)
        for (let guard = 0; guard <= Math.min(2, guardRuns); guard++) {
          const battle: Orbit = {
            region,
            hour,
            front: hour,
            attacker,
            defender,
            raid,
            guard,
            raidRuns,
            guardRuns,
            ends: hour + 6,
            until: hour + 9,
          };
          for (const secured of [true, false]) {
            const next = afterExtraction(raid, raidRuns, secured);
            const result = fleetResult(
              { ...war, orbits: [battle] },
              { id: 'test', region, opened: hour, out: true, level: 0, pledges: [attacker], fleet: { hour, secured } },
            );
            const updated = result.war.orbits![0]!;
            assert.deepEqual([updated.raid, updated.raidRuns], [next.marks, next.runs]);
            const lead = relayLead(next.marks, next.runs, guard, guardRuns);
            assert.equal(victor(updated), lead > 0 ? attacker : lead < 0 ? defender : null);
            assert.equal(lead + relayLead(guard, guardRuns, next.marks, next.runs), 0);
            if (!guardRuns || !next.runs) assert.equal(lead, 0);
          }
        }
    }
  }
});
