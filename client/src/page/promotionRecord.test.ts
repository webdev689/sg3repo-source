import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo } from '../../../shared/crew/cargo.ts';
import { careerOf, lastCommanderLevel } from '../../../shared/crew/commanderCareer.ts';
import { crewOf, sent, sortie } from '../../../shared/crew/crewForTests.ts';
import { boardOf, gearDesk } from '../../../shared/crew/gearDesk.ts';
import { gunLevels, gunXp } from '../../../shared/crew/marketWeapon.ts';
import { storeGun } from '../../../shared/crew/recruitRoster.ts';
import { sortieOf } from '../../../shared/crew/sortie.ts';
import { workshopDesk } from '../../../shared/crew/workshop.ts';
import { promotions } from './promotionRecord.ts';

test('one settlement tells the commander, both promoted soldiers and both fired serials in order', () => {
  const { crew, have, fly } = crewOf(2);
  have(({ soldiers, guns }) => {
    soldiers[0]!.points = 8;
    Object.assign(soldiers[1]!, { rank: 'Trooper', points: 28 });
    for (const gun of guns) gun.xp = gunXp - 100;
  });
  const before = crew();
  const team = before.soldiers.map((person) => sent(person, { gun: person.weapon, shots: 2 }));
  const mission = sortie('m1', team);
  assert.equal(fly([mission]).error, undefined);
  const after = crew();
  const news = promotions(before, after);
  assert.deepEqual(
    news.map(({ kind, from, to }) => [kind, from, to]),
    [
      ['commander', 1, 2],
      ['soldier', 0, 1],
      ['soldier', 1, 2],
      ['ready', 1, 2],
      ['ready', 1, 2],
    ],
  );
  const [commander] = news;
  assert.ok(commander?.kind === 'commander');
  assert.equal(commander.gain, mission.credits);
  assert.deepEqual(commander.progress, careerOf(after.banked!));
  const soldiers = news.filter((item) => item.kind === 'soldier');
  assert.deepEqual(
    soldiers.map((item) => [item.person.call, item.gain]),
    team.map((person) => [person.call, 2]),
  );
  const ready = news.filter((item) => item.kind === 'ready');
  assert.deepEqual(
    ready.map((item) => [item.weapon.id, item.weapon.level]),
    team.map((person) => [person.gun, 1]),
  );
  assert.deepEqual(crew(), after);
  assert.deepEqual(promotions(after, crew()), []);
  assert.equal(fly([{ ...mission, credits: 0 }]).error, undefined);
  assert.deepEqual(promotions(after, crew()), []);
});

test('a tracked gun needs a workshop upgrade to claim a level, activate its perk and retain excess XP', () => {
  const { crew, have, open, owner, fly } = crewOf(1);
  have((all) => {
    Object.assign(all.guns[0]!, { level: 4, xp: gunXp - 20, rarity: 1, perks: ['Entrenched'] });
    addCargo(all, 'material', 0, 12);
  });
  const start = crew();
  const lead = start.soldiers[0]!;
  const gun = lead.weapon;
  fly([sortie('m1', [sent(lead, { gun, shots: 1 })])]);
  const before = crew();
  const [ready] = promotions(start, before);
  assert.ok(ready?.kind === 'ready');
  assert.deepEqual([ready.weapon.level, ready.to, ready.damageBonus, ready.unlocked], [4, 5, 0, []]);
  const order = { kind: 'upgrade', gun, revision: boardOf(before).revision } as const;
  workshopDesk(open, owner.alias, order);
  const after = crew();
  const [upgrade] = promotions(before, after);
  assert.ok(upgrade?.kind === 'weapon');
  assert.deepEqual([upgrade.from, upgrade.to, upgrade.unlocked, upgrade.damageBonus], [4, 5, ['Entrenched'], 1]);
  assert.equal(upgrade.weapon.xp, 81);
  assert.throws(() => workshopDesk(open, owner.alias, order), /changed/);
  assert.deepEqual(promotions(after, crew()), []);
});

test('only successful workshop pushes announce a new overcharge rank', () => {
  const { crew, have, open, owner } = crewOf(1);
  have((all) => {
    Object.assign(all.guns[0]!, { level: gunLevels, xp: 0 });
    addCargo(all, 'anomalous', 0, 110);
  });
  const gun = crew().guns[0]!.id;
  let rank = 0;
  let misses = 0;
  for (let attempt = 0; rank < 10 && attempt < 50; attempt++) {
    const before = crew();
    workshopDesk(open, owner.alias, { kind: 'push', gun, revision: boardOf(before).revision });
    const after = crew();
    const news = promotions(before, after);
    if (after.guns[0]!.failures) {
      misses++;
      assert.deepEqual(news, []);
    } else {
      const [item] = news;
      assert.ok(item?.kind === 'overcharge');
      assert.deepEqual([item.from, item.to, item.damageBonus], [rank, rank + 1, 3]);
      rank++;
    }
  }
  assert.equal(rank, 10);
  assert.ok(misses > 0);
});

test('legacy payouts crossing several levels collapse to the actual new rank or level with its unlocks', () => {
  const { crew, have, fly } = crewOf(1);
  have(({ soldiers, guns }) => {
    Object.assign(soldiers[0]!, { points: 99, rank: 'Sergeant' });
    Object.assign(guns[0]!, { rarity: 2, perks: ['Deadeye', 'Momentum'] });
  });
  const before = crew();
  const lead = before.soldiers[0]!;
  fly([sortie('legacy', [sent(lead)], { credits: 451440 })]);
  const after = crew();
  const [commander, soldier, gun] = promotions(before, after);
  assert.ok(commander?.kind === 'commander' && commander.to === lastCommanderLevel);
  assert.ok(soldier?.kind === 'soldier' && soldier.person.rank === 'Veteran');
  assert.ok(gun?.kind === 'weapon' && gun.to === gunLevels);
  assert.deepEqual(gun.unlocked, ['Deadeye', 'Momentum']);
  fly([sortie('later', [sent(lead)])]);
  assert.deepEqual(promotions(after, crew()), []);
});

test('a Cross-Trained soldier fires only the secondary and the Workshop upgrades it and an identical spare', () => {
  const { crew, have, open, owner, fly } = crewOf(1);
  have((all) => {
    all.soldiers[0]!.handling = 'H7';
    storeGun(all, 0, 'Second weapon');
    storeGun(all, 0, 'Spare');
    for (const gun of all.guns) gun.xp = gunXp - 100;
    all.guns[2]!.xp = gunXp;
    addCargo(all, 'material', 0, 16);
  });
  const initial = crew();
  const secondary = initial.guns[1]!.id;
  const spare = initial.guns[2]!.id;
  const id = initial.soldiers[0]!.id;
  gearDesk(open, owner.alias, { revision: boardOf(initial).revision, id, gun: secondary, slot: 'secondary' });
  const before = crew();
  const lead = before.soldiers[0]!;
  assert.equal(lead.secondary, secondary);
  const sentLead = sent(lead, { gun: lead.weapon, shots: 0, secondary, secondaryShots: 2 });
  const mission = sortieOf(sortie('second', [sentLead]));
  assert.ok(mission);
  assert.equal(fly([mission]).error, undefined);
  const paid = crew();
  const ready = promotions(before, paid);
  assert.equal(ready.length, 1);
  assert.ok(ready[0]?.kind === 'ready' && ready[0].slot === 'secondary' && ready[0].weapon.id === secondary);
  for (const gun of [spare, secondary])
    workshopDesk(open, owner.alias, { revision: boardOf(crew()).revision, kind: 'upgrade', gun });
  const after = crew();
  assert.deepEqual(
    after.guns.map((copy) => copy.level),
    [1, 2, 2],
  );
  const news = promotions(paid, after);
  assert.equal(news.length, 1);
  const [item] = news;
  assert.ok(item?.kind === 'weapon' && item.slot === 'secondary' && item.weapon.id === secondary);
  assert.equal(item.person.id, id);
});

test('changing the wallet, mastery, carrier, selection, identity or an unknown baseline earns no promotion', () => {
  const { crew } = crewOf(2);
  const before = crew();
  const spare = storeGun(before, 0, 'Spare');
  const after = structuredClone(before);
  after.credits += 5000;
  after.mastered = { 'Jovian/0': 2 };
  after.squad.reverse();
  after.soldiers[0]!.weapon = spare;
  after.guns[0]!.level = 4;
  after.guns.at(-1)!.level = 5;
  assert.deepEqual(promotions(before, after), []);
  after.banked = 5000;
  assert.deepEqual(promotions(before, { ...after, commander: 'Another' }), []);
  assert.deepEqual(promotions(before, { ...after, faction: 'Crimson' }), []);
  delete before.banked;
  assert.deepEqual(promotions(before, after), []);
});

test('loss, a returned loan, a different member or an unreadable roll cannot claim an advancement', () => {
  const { crew } = crewOf(1);
  const before = crew();
  const after = crew();
  Object.assign(after.soldiers[0]!, { points: 10, rank: 'Trooper' });
  after.guns[0]!.level = 3;
  after.soldiers[0]!.status = 'loan';
  assert.deepEqual(promotions(before, after), []);
  after.soldiers[0]!.status = 'dead';
  assert.deepEqual(promotions(before, after), []);
  after.soldiers[0]!.status = 'active';
  after.soldiers[0]!.id = 'sother-1';
  after.guns[0]!.lost = true;
  assert.deepEqual(promotions(before, after), []);
  after.guns[0]!.lost = false;
  after.guns[0]!.xp = -1;
  assert.deepEqual(promotions(before, after), []);
});
