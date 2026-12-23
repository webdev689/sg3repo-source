import assert from 'node:assert/strict';
import { test } from 'node:test';
import { factions } from '../../../shared/crew/portrait.ts';
import { recruitDesk } from '../../../shared/crew/recruitDesk.ts';
import { newRoster, openingRecruit, type Roster } from '../../../shared/crew/recruitRoster.ts';
import { recruitFile } from '../../../shared/crew/recruitSave.ts';
import { crewKeys, localCrew, selectedStarfarer } from '../../../shared/crew/starfarer.ts';
import { checkCrew, syncCrew } from './commanderCrew.ts';
import { commanderStorage, forgetCommander } from './commanderStorage.ts';

const name = 'Mariner';
const { primary, legacy } = crewKeys(name);
const service = { seed: 83544, points: 275, kills: 86 };

function browser() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
  return { data, open: () => storage };
}

test('the four slots share a callsign but enlist their actual survivor and issue one matching carbine each', () => {
  const { open, data } = browser();
  const slots = Array.from(factions.keys(), (slot) => commanderStorage(open, slot));
  for (const slot of slots) assert.deepEqual(checkCrew(slot, name), { faction: null });
  assert.equal(data.size, 0);
  for (const [index, faction] of factions.entries()) {
    const slot = slots[index]!;
    const report = { ...service, seed: service.seed + index };
    const survivor = openingRecruit(name, report);
    assert.deepEqual(syncCrew(slot, name, faction, report), { faction });
    const crew = recruitFile(slot, name).crew!;
    assert.equal(crew.soldiers.length, 1);
    assert.deepEqual(crew.squad, [survivor.id]);
    assert.equal(crew.credits, newRoster(name).credits);
    assert.equal(crew.guns.length, 1);
    const gun = crew.guns[0]!;
    assert.equal(gun.f, faction);
    assert.equal(gun.type, 0);
    assert.equal(gun.issuedTo, survivor.id);
    assert.equal(crew.soldiers[0]!.weapon, gun.id);
    const lead = selectedStarfarer(localCrew(slot, name), name)!;
    assert.equal(lead.name, survivor.name);
    assert.equal(lead.call, survivor.call);
    assert.equal(lead.seed, survivor.seed);
    assert.equal(lead.faction, faction);
    assert.equal(lead.kills, report.kills);
    assert.equal(lead.points, report.points);
    assert.equal(lead.missions, 1);
    assert.equal(recruitDesk(slot, name, faction, Date.now(), undefined, report).returning?.call, lead.call);
  }
  assert.deepEqual(
    slots.map((slot) => checkCrew(slot, name).faction),
    factions,
  );
  forgetCommander(slots[1]!, name);
  assert.deepEqual(
    slots.map((slot) => checkCrew(slot, name).faction),
    ['Crimson', null, 'Saturnian', 'Dorset'],
  );
});

test('resuming an older roster never reissues, revives, replaces an affiliation or rotates applicants', () => {
  const { open, data } = browser();
  assert.deepEqual(syncCrew(open, name, 'Crimson', service), { faction: 'Crimson' });
  const crew = recruitFile(open, name).crew!;
  const soldier = crew.soldiers[0]!;
  soldier.status = 'dead';
  soldier.weapon = '';
  crew.guns[0]!.lost = true;
  crew.squad = [];
  crew.recruitDay = 1;
  data.clear();
  data.set(legacy, JSON.stringify(crew));
  const before = [...data];
  assert.deepEqual(checkCrew(open, name), { faction: 'Crimson' });
  assert.deepEqual(syncCrew(open, name, 'Crimson', service), { faction: 'Crimson' });
  assert.match(syncCrew(open, name, 'Jovian', service).error!, /already serves Crimson/);
  assert.equal(selectedStarfarer(localCrew(open, name), name), null);
  assert.deepEqual([...data], before);
});

test('a crew predating the survivor system receives no invented soldier even on a later retry', () => {
  const { open, data } = browser();
  data.set(legacy, JSON.stringify({ ...newRoster(name), credits: 72 }));
  assert.deepEqual(checkCrew(open, name), { faction: null });
  assert.deepEqual(syncCrew(open, name, 'Dorset'), { faction: 'Dorset' });
  const saved = JSON.parse(data.get(primary)!) as Roster;
  assert.equal(saved.credits, 72);
  assert.equal(saved.guns.length, 0);
  assert.equal(saved.soldiers.length, 0);
  const before = [...data];
  assert.deepEqual(syncCrew(open, name, 'Dorset', service), { faction: 'Dorset' });
  assert.deepEqual([...data], before);
});

test('blocked, full, damaged, wrong-owner and unverified storage never masquerade as a saved enlistment', () => {
  const { open, data } = browser();
  const blocked = () => {
    throw Error('blocked');
  };
  assert.match(checkCrew(blocked, name).error!, /unavailable/);
  assert.match(syncCrew(blocked, name, 'Jovian', service).error!, /unavailable/);
  assert.match(syncCrew(open, ' ', 'Jovian', service).error!, /commander/);
  for (const bad of ['{', JSON.stringify(newRoster('Someone Else'))]) {
    data.set(primary, bad);
    assert.match(checkCrew(open, name).error!, /unreadable/);
    assert.match(syncCrew(open, name, 'Jovian', service).error!, /unreadable/);
    assert.deepEqual([...data], [[primary, bad]]);
  }
  data.clear();
  const full = () => ({ ...open(), setItem: blocked });
  assert.match(syncCrew(full, name, 'Jovian', service).error!, /save the crew/);
  const missing = () => ({ ...open(), setItem: () => undefined });
  assert.match(syncCrew(missing, name, 'Jovian', service).error!, /verify the crew/);
  assert.equal(data.size, 0);
  assert.deepEqual(syncCrew(open, name, 'Jovian', service), { faction: 'Jovian' });
  assert.equal(recruitFile(open, name).crew!.guns.length, 1);
});

test('another tab enlisting during confirmation wins without a second grant or a stale write', () => {
  const winner = browser();
  assert.deepEqual(syncCrew(winner.open, name, 'Saturnian', service), { faction: 'Saturnian' });
  const original = [...winner.data];
  let reads = 0;
  const delayed = () => ({
    getItem: (key: string) => {
      if (key === primary) reads++;
      return reads < 3 ? null : winner.open().getItem(key);
    },
    setItem: () => assert.fail('Cannot replace a newly committed roster'),
  });
  const result = syncCrew(delayed, name, 'Jovian', service);
  assert.match(result.error!, /changed/);
  assert.deepEqual([...winner.data], original);
  assert.deepEqual(checkCrew(winner.open, name), { faction: 'Saturnian' });
});
