import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf } from './crewForTests.ts';
import { crewKeys, localCrew, selectedStarfarer } from './starfarer.ts';
import type { Roster } from './recruitRoster.ts';

test('a crew from before ranks and guns asked more keeps every rank and level, and is counted up once', () => {
  const { open, crew, fly, have, kept } = crewOf(1);
  have((all) => {
    const [person] = all.soldiers;
    Object.assign(person!, { points: 70, rank: 'Sergeant' });
    Object.assign(all.guns[0]!, { level: 7, xp: 400 });
    all.mastery['Jovian/0'] = 3500;
  });
  const now = crew();
  // As it was kept before.
  const old = structuredClone<Roster>(now);
  delete old.paced;
  old.soldiers[0]!.points = 14;
  old.guns[0]!['xp'] = 40;
  old.mastery['Jovian/0'] = 350;
  const { primary } = crewKeys('Mariner');
  kept.set(primary, JSON.stringify(old));
  assert.equal(selectedStarfarer(localCrew(open, 'Mariner'), 'Mariner')!.rank, 'Sergeant', 'the page reads it first');
  assert.deepEqual(crew(), now);
  assert.ok(!kept.get(primary)!.includes('"paced"'), 'reading it writes nothing');
  fly([]);
  assert.deepEqual(JSON.parse(kept.get(primary)!), now, 'and it is kept so');
  fly([]);
  assert.deepEqual(crew(), now, 'once');
});
