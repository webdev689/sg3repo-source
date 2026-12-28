import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOwner, type CrewOwner } from './crewOwner.ts';
import { factions } from './portrait.ts';
import { enlist } from './crewForTests.ts';
import {
  newRoster,
  type OpeningService,
  type PersonalMarket,
  type RecruitFaction,
  type Roster,
} from './recruitRoster.ts';
import { recruitFile } from './recruitSave.ts';
import { crewKeys, localCrew, selectedStarfarer } from './starfarer.ts';
import { checkCrew, syncCrew } from './commanderCrew.ts';

const name = 'Mariner';
const { primary, legacy } = crewKeys(name);
const service = { seed: 83544, points: 275, kills: 86 };
const owner = (alias: string, faction: RecruitFaction, survivor?: OpeningService, earned = 0): CrewOwner => ({
  ...{ alias, faction, earned },
  ...(survivor && { survivor }),
});

function browser() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
  return { data, open: () => storage };
}

test('resuming an older roster never reissues, revives, replaces an affiliation or rotates applicants', () => {
  const { open, data } = browser();
  assert.deepEqual(syncCrew(open, owner(name, 'Crimson', service)), { faction: 'Crimson' });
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
  assert.deepEqual(syncCrew(open, owner(name, 'Crimson', service)), { faction: 'Crimson' });
  assert.match(syncCrew(open, owner(name, 'Jovian', service)).error!, /already serves Crimson/);
  assert.equal(selectedStarfarer(localCrew(open, name), name), null);
  assert.deepEqual([...data], before);
});

test('a crew predating the survivor system receives no invented soldier even on a later retry', () => {
  const { open, data } = browser();
  data.set(legacy, JSON.stringify({ ...newRoster(name), credits: 72 }));
  assert.deepEqual(checkCrew(open, name), { faction: null });
  assert.deepEqual(syncCrew(open, owner(name, 'Dorset')), { faction: 'Dorset' });
  const saved = JSON.parse(data.get(primary)!) as Roster;
  assert.equal(saved.credits, 72);
  assert.equal(saved.guns.length, 0);
  assert.equal(saved.soldiers.length, 0);
  const before = [...data];
  assert.deepEqual(syncCrew(open, owner(name, 'Dorset', service)), { faction: 'Dorset' });
  assert.deepEqual([...data], before);
});

test('blocked, full, damaged, wrong-owner and unverified storage never masquerade as a saved enlistment', () => {
  const { open, data } = browser();
  const blocked = () => {
    throw Error('blocked');
  };
  assert.match(checkCrew(blocked, name).error!, /unavailable/);
  assert.match(syncCrew(blocked, owner(name, 'Jovian', service)).error!, /unavailable/);
  assert.match(syncCrew(open, owner(' ', 'Jovian', service)).error!, /commander/);
  for (const bad of ['{', JSON.stringify(newRoster('Someone Else'))]) {
    data.set(primary, bad);
    assert.match(checkCrew(open, name).error!, /unreadable/);
    assert.match(syncCrew(open, owner(name, 'Jovian', service)).error!, /unreadable/);
    assert.deepEqual([...data], [[primary, bad]]);
  }
  data.clear();
  const full = () => ({ ...open(), setItem: blocked });
  assert.match(syncCrew(full, owner(name, 'Jovian', service)).error!, /save the crew/);
  const missing = () => ({ ...open(), setItem: () => undefined });
  assert.match(syncCrew(missing, owner(name, 'Jovian', service)).error!, /verify the crew/);
  assert.equal(data.size, 0);
  assert.deepEqual(syncCrew(open, owner(name, 'Jovian', service)), { faction: 'Jovian' });
  assert.equal(recruitFile(open, name).crew!.guns.length, 1);
});

test('another tab enlisting during confirmation wins without a second grant or a stale write', () => {
  const winner = browser();
  assert.deepEqual(syncCrew(winner.open, owner(name, 'Saturnian', service)), { faction: 'Saturnian' });
  const original = [...winner.data];
  let reads = 0;
  const delayed = () => ({
    getItem: (key: string) => {
      if (key === primary) reads++;
      return reads < 2 ? null : winner.open().getItem(key);
    },
    setItem: () => assert.fail('Cannot replace a newly committed roster'),
  });
  const result = syncCrew(delayed, owner(name, 'Jovian', service));
  assert.match(result.error!, /changed/);
  assert.deepEqual([...winner.data], original);
  assert.deepEqual(checkCrew(winner.open, name), { faction: 'Saturnian' });
});

test('what a commander brings back from their missions is paid to the crew once, and never taken again', () => {
  const { open, data } = browser();
  const paid = (earned: number) => {
    assert.deepEqual(syncCrew(open, owner(name, 'Dorset', service, earned)), { faction: 'Dorset' });
    return recruitFile(open, name).crew!.credits - newRoster(name).credits;
  };
  assert.equal(paid(120), 120);
  assert.equal(paid(120), 120);
  assert.equal(paid(150), 150);
  const before = [...data];
  assert.equal(paid(30), 150, 'a file from before the last mission takes nothing back');
  assert.deepEqual([...data], before);
});

test('supplies from when they were sold one at a time are paid back once, with the Medpatches brought home', () => {
  const { open } = browser();
  const market = { version: 1, patches: 3, frags: 2, glyphs: [], outfits: [], weapons: [], lastPurchase: 0 } as const;
  const file = recruitFile(open, name);
  file.write({ ...newRoster(name), credits: 10, market: structuredClone(market) as unknown as PersonalMarket });
  const settled = (medkit: number[]) => {
    const home = { alias: name, pledge: 'Dorset', haul: { bank: { credits: 0, medkit } } } as const;
    assert.deepEqual(syncCrew(open, crewOwner(home)!), { faction: 'Dorset' });
    return recruitFile(open, name).crew!;
  };
  const { credits, market: left } = settled([2, 1, 0, 1, 0]);
  assert.deepEqual([credits, left!.patches, left!.frags], [10 + 15 * 9, 0, undefined]);
  assert.equal(settled([2, 1, 0, 1, 0]).credits, credits);
  assert.equal(settled([5, 1, 0, 1, 0]).credits, credits + 15 * 3, 'only those brought home since');
  assert.equal(settled([]).credits, credits + 15 * 3);
});

test('settling a crew that has enlisted leaves the file it would have enlisted with, whoever it starts with', () => {
  const when = Date.UTC(2026, 11, 25, 9);
  for (const faction of factions)
    for (const survivor of [undefined, service]) {
      const [direct, before] = [browser(), browser()];
      assert.deepEqual(syncCrew(direct.open, owner(name, faction, survivor), when), { faction });
      enlist(before.open, name, faction, when, survivor);
      assert.deepEqual(syncCrew(before.open, owner(name, faction, survivor), when), { faction });
      assert.deepEqual([...direct.data], [...before.data]);
    }
});

test('one more Shard is credited exactly near the safe integer limit, even on a repeated sync', () => {
  const { open } = browser();
  const add = (shards: number) => syncCrew(open, { ...owner(name, 'Dorset'), shards });
  const most = Number.MAX_SAFE_INTEGER;
  for (const total of [most - 1, most, most]) {
    assert.deepEqual(add(total), { faction: 'Dorset' });
    const { found, shards } = recruitFile(open, name).crew!;
    assert.deepEqual([found, shards], [total, total]);
  }
  assert.match(add(most + 1).error!, /full/);
  assert.equal(recruitFile(open, name).crew!.shards, most);
});

test('a settled crew is read once each time it is asked for', () => {
  const { open, data } = browser();
  syncCrew(open, owner(name, 'Crimson', service));
  let reads = 0;
  const counted = () => ({
    getItem: (key: string) => (reads++, data.get(key) ?? null),
    setItem: () => assert.fail('nothing to write'),
  });
  assert.deepEqual(syncCrew(counted, owner(name, 'Crimson', service)), { faction: 'Crimson' });
  assert.equal(reads, 1);
});

test('a crew file with a name every object has, or a number past counting, is refused however deep it lies', () => {
  const { open, data } = browser();
  syncCrew(open, owner(name, 'Crimson', service));
  const good = data.get(primary)!;
  assert.ok(good.includes('"mastery":{}'));
  const holding = (inside: string) => good.replace('"mastery":{}', `"mastery":{},"kept":${inside}`);
  data.set(primary, holding('{"a":[{"b":1e300}]}'));
  assert.equal(checkCrew(open, name).error, undefined);
  for (const bad of ['{"__proto__":{}}', '[{"constructor":1}]', '{"a":{"prototype":1}}', '[[1e999]]', '{"a":-1e400}']) {
    data.set(primary, holding(bad));
    assert.match(checkCrew(open, name).error ?? '', /unreadable/, bad);
  }
});
