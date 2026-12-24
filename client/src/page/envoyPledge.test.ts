import assert from 'node:assert/strict';
import { test } from 'node:test';
import { factions } from '../../../shared/crew/portrait.ts';
import { inspectRecruitBoard, recruitDesk } from '../../../shared/crew/recruitDesk.ts';
import { crewKeys } from '../../../shared/crew/starfarer.ts';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import { savedPledge } from './envoyPledge.ts';

const commander = 'Kestrel';
const service = { seed: 31, points: 50, kills: 2 };

function fixture() {
  const records = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
  });
  return { records, open };
}

test('the assigned faction survives inspecting every quarter and reading the legacy crew file', () => {
  for (const faction of factions) {
    const { records, open } = fixture();
    const blank = { kind: 'crewPledge', commander, faction: null };
    const confirmed = { kind: 'crewPledge', commander, faction };
    assert.deepEqual(savedPledge(commander, open), blank);
    assert.equal(records.size, 0);
    assert.equal(syncCrew(open, { alias: commander, faction, survivor: service, earned: 0 }).faction, faction);
    const before = [...records];
    assert.deepEqual(savedPledge(commander, open), confirmed);
    assert.equal(savedPledge('Visitor', open).faction, null);
    for (const ward of factions) {
      const list = inspectRecruitBoard(open, commander, ward, Date.now() + 86400000, service);
      assert.equal(list.pledge, faction);
      assert.equal(list.faction, ward);
      assert.ok(list.returning);
    }
    assert.deepEqual([...records], before);
    const { primary, legacy } = crewKeys(commander);
    const old = records.get(primary)!;
    records.clear();
    records.set(legacy, old);
    assert.deepEqual(savedPledge(commander, open), confirmed);
    records.set(primary, JSON.stringify({ ...JSON.parse(old), commander: 'Different' }));
    assert.deepEqual(savedPledge(commander, open), blank);
    records.set(primary, '{');
    assert.deepEqual(savedPledge(commander, open), blank);
    assert.equal(
      savedPledge(commander, () => {
        throw Error('no access');
      }).faction,
      null,
    );
  }
});

test('the first confirmed pin after a UTC rotation uses the same six files that inspection displayed', () => {
  const { records, open } = fixture();
  assert.equal(syncCrew(open, { alias: commander, faction: 'Dorset', survivor: service, earned: 0 }).faction, 'Dorset');
  const now = Date.now();
  const next = now + 86400000;
  const before = [...records];
  const prior = inspectRecruitBoard(open, commander, 'Dorset', now, service);
  const board = inspectRecruitBoard(open, commander, 'Dorset', next, service);
  const id = board.candidates[0]!.id;
  assert.notEqual(board.revision, prior.revision);
  assert.throws(
    () => recruitDesk(open, commander, 'Dorset', next, { kind: 'pin', revision: prior.revision, id }, service),
    /changed/,
  );
  assert.deepEqual([...records], before);
  const pinned = recruitDesk(open, commander, 'Dorset', next, { kind: 'pin', revision: board.revision, id }, service);
  assert.equal(pinned.pinned, id);
  assert.deepEqual(pinned.candidates, board.candidates);
  assert.equal(pinned.pledge, 'Dorset');
});
