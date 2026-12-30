import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countCargo, vessel } from '../../shared/crew/cargo.ts';
import { crewOf, now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import { storeGun } from '../../shared/crew/recruitRoster.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { breakGun, handleCargo, storageOf } from '../../shared/crew/storage.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { perksOf } from '../../shared/war/perks.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';
import { FILES, HOLD, WAR, answerLater, bound, idsOf, pads, started, together } from './missionForTests.ts';

test('a mission that is over leaves none chosen, unless whoever leads has already chosen the next', async () => {
  const { ada, ben, pass, over } = await together();
  pass(1);
  for (const page of [ada, ben]) page.says({ flight: null });
  over.how = true;
  pass(6);
  assert.deepEqual([ada.rally!.start, ada.rally!.planned], [null, null]);
  await settled();
  ada.says({ down: null, ready: true });
  pass(5);
  assert.deepEqual([ada.rally!.planned, ada.rally!.start], [null, null], 'nobody goes straight down again');
});

test('those who are ready wait for one who is slow to come back, and not for good', async () => {
  const { ada, ben, pass } = await together();
  pass(1);
  // Ben's page still shows how a mission that is over ended.
  ben.says({ down: { mission: 0, ground: '', from: 0 } });
  ada.says({ down: null, ready: true });
  pass(1);
  await settled();
  pass(19);
  assert.deepEqual([ada.rally!.start, ada.rally!.count], [null, null]);
  pass(14);
  assert.deepEqual(ada.rally!.start!.names, ['Harrow']);
  assert.equal(ben.rally!.seat, null);
});

test('a mission ends once they have all come back to the pads, and not for one who may still return', async () => {
  const { ada, ben, pass, gone } = await together();
  pass(1);
  gone(ben);
  ada.says({ down: null, ready: true });
  pass(30);
  assert.equal(started(ada), 1, 'the one who is gone may come back to it');
  pass(31);
  assert.equal(started(ada), null);
  await settled();
  pass(3.2);
  assert.equal(started(ada), 2, 'and those at the pads may go down again');
  ada.says({ down: { mission: 2, ground: '', from: 0 } });
  pass(11);
  ada.says({ down: null, ready: false });
  pass(1);
  assert.equal(ada.rally!.start, null);
});

test('a mission whose work was done is counted once, and everyone is told what it did', async () => {
  for (const out of [true, false]) {
    const { ada, ben, pass, over, counted, paid } = await together();
    pass(1);
    const receipt = ada.rally!.start!.receipt;
    assert.ok(receipt);
    Object.assign(over, { how: out, done: true });
    pass(6);
    await settled();
    pass(0.1);
    const [{ id, ...result } = { id: '' }, ...more] = counted;
    assert.deepEqual([id, ada.rally!.paidReceipt, ben.rally!.paidReceipt], [receipt, receipt, receipt]);
    assert.deepEqual([more, new Set([id, ...paid.map(({ sortie }) => sortie.id)]).size, paid.length], [[], 1, 2]);
    assert.deepEqual(result, {
      region: HOLD.at,
      opened: HOUR_NOW,
      level: 1,
      out,
      pledges: ['Jovian'],
      voters: out ? [{ account: 'ada', slot: 0, alias: 'Harrow', seed: null, faction: 'Jovian', began: now }] : [],
    });
    for (const page of [ada, ben])
      assert.deepEqual(page.rally!.told, { number: 1, at: HOLD.at, moved: -0.12, bar: 0.38 });
  }
  const { ada, pass, over, counted } = await together();
  pass(1);
  over.how = false;
  pass(6);
  await settled();
  assert.deepEqual([counted, ada.rally!.told], [[], null], 'one that was lost does nothing');
});

test('a mission is flown on the front it was begun for, and its squad has what its planets send', async () => {
  const { ada, pass, wages, over, counted } = await together();
  const { perks } = JSON.parse(ada.rally!.start!.manifest) as { perks: string[] };
  assert.deepEqual(perks, perksOf(WAR, ['Jovian']));
  wages(warWith());
  pass(1);
  Object.assign(over, { how: true, done: true });
  pass(1);
  assert.equal(counted[0]!.opened, HOUR_NOW, 'the front closed while they were down');
});

test('a mission is counted though the accounts are starting over, and its squad is told where it never is', async () => {
  const { ada, pass, over, counted, accounts } = await together();
  const waits = async (seconds: number) => {
    for (let second = 0; second < seconds; second++) {
      pass(1);
      await settled();
    }
  };
  accounts.deaf = 4;
  Object.assign(over, { how: true, done: true });
  await waits(10);
  assert.deepEqual([counted.length, ada.rally!.told], [0, null]);
  await waits(10);
  assert.deepEqual([counted.length, ada.rally!.told?.moved], [1, -0.12]);
  const other = await together();
  other.accounts.deaf = Infinity;
  Object.assign(other.over, { how: true, done: true });
  for (let second = 0; second < 70; second++) {
    other.pass(1);
    await settled();
  }
  assert.deepEqual([other.counted.length, other.ada.rally!.told?.moved], [0, null]);
});

test('a mission that is over pays everyone who went, once, and tells each when it is kept', async () => {
  const { ada, ben, pass, over, paid } = await together();
  pass(1);
  assert.deepEqual([paid.length, ada.rally!.paid], [0, 0]);
  over.how = true;
  pass(1);
  assert.deepEqual(
    paid.map(({ account, credits, sortie }) => [account, credits, sortie.team.map(({ id }) => id.startsWith('other'))]),
    [
      ['ada', 0, [false, true]],
      ['ben', 0, [true, false]],
    ],
    'its work was not done, and nobody is paid for that',
  );
  const [hers, theirs] = paid;
  assert.deepEqual([hers!.sortie.id === theirs!.sortie.id, hers!.sortie.at], [true, now]);
  await settled();
  pass(6);
  assert.deepEqual([paid.length, ada.rally!.paid, ben.rally!.paid], [2, 1, 1]);
  assert.equal(ada.rally!.start, null);
});

test('the accounts are told the weapon each went down with, and no page is told any by its id', async () => {
  const hers = crewOf(2, 'Harrow');
  const { arrives, pass, over, paid } = pads({ ada: hers });
  const [first, second] = hers.crew().soldiers.map(({ weapon }) => weapon);
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(hers) });
  const ben = await arrives('ben', { ready: true });
  pass(3.2);
  for (const page of [ada, ben]) page.lands();
  over.how = true;
  pass(1);
  assert.deepEqual(
    paid.map(({ sortie }) => sortie.team.map(({ gun }) => gun)),
    [
      [first, undefined, second],
      [undefined, undefined, undefined],
    ],
  );
  assert.deepEqual(
    paid.map(({ sortie }) => sortie.cargo?.map(({ equipped }) => equipped)),
    [[first, second], [undefined]],
    'cargo and the deployment record use the same private serials',
  );
  for (const page of [ada, ben]) assert.ok(!JSON.stringify(page.rally).includes(`"${first}"`));
});

test('a lost pack costs only the materials on the pad at launch, even if another desk later adds stock', async () => {
  const hers = crewOf(2, 'Harrow');
  const id = hers.crew().soldiers[0]!.id;
  hers.have((crew) => {
    crew.itemSerial = 2;
    crew.goods = [
      { id: 'i1', kind: 'material', tier: 0, count: 7, where: id, x: 0, y: 0 },
      { id: 'i2', kind: 'material', tier: 0, count: 3, where: 'vessel', x: 0, y: 0 },
    ];
  });
  const { arrives, pass, over, paid, kept } = pads({ ada: hers });
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(hers) });
  pass(3.2);
  ada.lands();
  assert.ok(!JSON.stringify(ada.rally).includes('"down":['));
  hers.have((crew) =>
    handleCargo(crew, storageOf(crew), id, {
      action: 'move',
      item: 'i2',
      from: 'vessel',
      to: id,
      x: 0,
      y: 0,
      turned: false,
    }),
  );
  kept();
  assert.equal(hers.crew().goods![0]!.count, 10);
  over.done = true;
  over.status = ['left', 'standing'];
  over.how = true;
  pass(1);
  const report = sortieOf(JSON.parse(JSON.stringify(paid[0]!.sortie)))!;
  assert.equal(report.cargo![0]!.down!.find(({ id }) => id === 'i1')!.count, 7);
  assert.deepEqual(report.cargo![0]!.items, []);
  assert.equal(hers.fly([report]).error, undefined);
  assert.equal(hers.fly([report]).error, undefined);
  assert.deepEqual(
    hers.crew().goods!.map(({ count }) => count),
    [3],
  );
  assert.equal(hers.crew().reports[0]!.loot, undefined);
});

test('the accounts are told what each took down as it was then, so a pack stripped meanwhile is lost all the same', async () => {
  // Both crews have the same people, by the same ids.
  const crews = [5, 7].map((count) => {
    const crew = crewOf(2, 'Harrow');
    crew.have((roster) => {
      const { id: where, weapon } = roster.soldiers[0]!;
      roster.guns.find(({ id }) => id === weapon)!['attachments'] = { under: { item: 'grip', tier: 4 } };
      storeGun(roster, 0, 'Spare', { found: { rarity: 2, perks: ['Deadeye', 'Scavenger'] } });
      roster.guns.at(-1)!.stowed = { where, x: 0, y: 0 };
      roster.itemSerial = 1;
      roster.goods = [{ id: 'i1', kind: 'material', tier: 0, count, where, x: 0, y: 2 }];
    });
    return crew;
  });
  const [hers, his] = crews as [(typeof crews)[number], (typeof crews)[number]];
  const { arrives, pass, over, paid, kept } = pads({ ada: hers, ben: his }, { ben: FILES.ada });
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(hers) });
  const ben = await arrives('ben', { ready: true, squad: idsOf(his) });
  pass(3.2);
  for (const page of [ada, ben]) page.lands();
  const [lead, mate] = hers.crew().soldiers;
  const spare = hers.crew().guns.at(-1)!.id;
  for (const { have } of crews)
    have((roster) => {
      breakGun(roster, spare);
      roster.guns.find(({ id }) => id === lead!.weapon)!['attachments'] = {};
      roster.goods!.push({ id: 'i' + (++roster.itemSerial!).toString(36), kind: 'grip', tier: 4, count: 1 });
      roster.goods!.find(({ id }) => id === 'i1')!.where = vessel;
    });
  kept();
  Object.assign(over, { how: false, done: true, status: ['left', 'left', 'left', 'left'] });
  pass(1);
  for (const [seat, { fly, crew }] of crews.entries()) {
    const { sortie } = paid[seat]!;
    assert.deepEqual(
      sortie.cargo!.map(({ id, down }) => [id, down!.map(({ id, count, parts = [] }) => [id, count, parts.length])]),
      [
        [
          lead!.id,
          [
            ['i1', seat ? 7 : 5, 0],
            [spare, 1, 0],
            [lead!.weapon, 1, 1],
          ],
        ],
        [mate!.id, [[mate!.weapon, 1, 3]]],
      ],
    );
    const report = sortieOf(JSON.parse(JSON.stringify(sortie)));
    assert.ok(report);
    assert.ok(countCargo(crew(), 'material') > 7);
    assert.equal(fly([report]).error, undefined);
    assert.deepEqual([countCargo(crew(), 'material'), countCargo(crew(), 'grip', 4)], [0, 0]);
  }
});

test('the accounts are told whose intro each had, and from when to when their page was heard on the mission', async () => {
  const intro = { seed: 7 };
  const { ada, ben, pass, gone, time, over, paid } = await together({ ben: { ...FILES.ben, intro } });
  pass(1);
  time.now += 60_000;
  pass(1);
  // Ben comes back by choice, and Ada's page goes silent, though its link is still up.
  ben.says({ down: null });
  Object.assign(ada, { flown: undefined, says: () => undefined });
  time.now += 60_000;
  pass(1);
  gone(ada);
  time.now += 60_000;
  over.how = true;
  pass(1);
  assert.deepEqual(
    paid.map(({ account, seed, began, until }) => [account, seed, began - now, until - now]),
    [
      ['ada', null, 0, 60_000],
      ['ben', 7, 0, 60_000],
    ],
  );
});

test('whoever is back on duty while the squad waits at the pads goes with it, though the page says nothing new', async () => {
  const hers = crewOf(2, 'Harrow'),
    [lead, hurt] = idsOf(hers);
  hers.have((crew) => void (crew.soldiers[1]!.recoveryUntil = now + 60_000));
  const { arrives, pass, time } = pads({ ada: hers }),
    ada = await arrives('ada', { flight: HOLD, squad: [lead!, hurt!] }),
    ben = await arrives('ben');
  const seen = () => ben.rally!.commanders[0]!.squad.length;
  time.now += 59_000;
  pass(1.1);
  assert.equal(seen(), 1);
  time.now += 1000;
  pass(1.1);
  assert.equal(seen(), 2, 'the rest see them too');
  for (const page of [ada, ben]) page.says({ ready: true });
  pass(3.2);
  const { soldiers } = JSON.parse(ada.rally!.start!.manifest) as { soldiers: { id: string }[] };
  assert.equal(soldiers.length, 3);
});

test('whoever was on a mission goes on the next as it left them, and not before that is known', async () => {
  const hers = crewOf(2, 'Harrow');
  const { arrives, pass, over, kept, accounts } = pads({ ada: hers });
  const [lead, other] = hers.crew().soldiers;
  const ready = { down: null, flight: HOLD, ready: true, squad: idsOf(hers) };
  const ada = await arrives('ada', ready);
  pass(3.2);
  ada.lands();
  pass(1);
  hers.fly([sortie('m1', [sent(other!)])]);
  hers.have((crew) => void (crew.soldiers.find(({ id }) => id === lead!.id)!.recoveryUntil = now + 60_000));
  kept();
  over.how = true;
  pass(1);
  over.how = null;
  ada.says(ready);
  pass(9);
  assert.deepEqual([ada.rally!.start, ada.rally!.count], [null, null], 'the accounts have yet to answer');
  await settled();
  pass(3.2);
  const { number, soldiers, planned } = ada.rally!.start!;
  assert.deepEqual([number, soldiers.map(({ name }) => name), planned.won], [2, [other!.name], 1]);
  ada.lands();
  pass(1);
  accounts.down = true;
  ada.says(ready);
  pass(1);
  await settled();
  pass(9);
  assert.deepEqual([ada.rally!.start, ada.rally!.count], [null, null], 'nor where they do not');
});

test('a mission everyone was lost from waits five minutes for one of them, and settles then', async () => {
  const { ada, ben, pass, gone, arrives, paid, door } = await together();
  pass(1);
  assert.deepEqual(['ada', 'ben', 'odd'].map(door.flying), [true, true, false]);
  for (const page of [ada, ben]) gone(page);
  pass(290);
  const back = await arrives('ada', bound(1));
  pass(50);
  assert.deepEqual([paid.length, started(back)], [0, 1]);
  gone(back);
  pass(290);
  assert.equal(paid.length, 0);
  pass(10);
  assert.deepEqual(
    paid.map(({ account, credits }) => [account, credits]),
    [
      ['ada', 0],
      ['ben', 0],
    ],
  );
  assert.equal(door.flying('ada'), false);
  const later = await arrives('ada');
  pass(0.1);
  assert.deepEqual([started(later), later.rally!.planned], [null, null], 'and the next is chosen anew');
});

test('a mission that has ended keeps no empty room awake once its last page leaves', async () => {
  const { ada, ben, pass, gone, arrives, over, paid, clock } = await together();
  pass(1);
  over.how = true;
  pass(1);
  for (const page of [ada, ben]) gone(page);
  await settled();
  assert.deepEqual([clock.waiting, paid.length], [0, 2]);
  const back = await arrives('ada', { at: 'vessel' });
  pass(0.1);
  assert.deepEqual([started(back), back.rally!.planned, back.rally!.paid, paid.length], [null, null, 1, 2]);
});

test('one who left a mission is still told what became of their soldier, though it pays nobody once all have left', async () => {
  const { ada, ben, pass, gone, paid } = await together();
  pass(1);
  gone(ben);
  ada.says({ down: null });
  pass(61);
  assert.deepEqual(
    paid.map(({ account, credits, sortie }) => [
      account,
      credits,
      sortie.primary,
      sortie.team.map(({ status }) => status),
    ]),
    [
      ['ada', 0, false, ['standing', 'standing']],
      ['ben', 0, false, ['standing', 'standing']],
    ],
  );
});

test('a player who comes back as another commander has left the mission of the one who flew it, who is paid once', async () => {
  const { arrives, pass, gone, paid } = pads({}, { 'ada#1': { ...FILES.ada, alias: 'Second' } });
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  ada.lands();
  pass(1);
  gone(ada);
  const second = await arrives('ada#1', { at: 'vessel' });
  assert.deepEqual([second.rally!.seat, second.rally!.commanders[0]!.name], [null, 'Second']);
  pass(1);
  assert.deepEqual([started(second), paid.map(({ alias }) => alias)], [null, ['Harrow']]);
  await settled();
  second.says({ at: 'pads', flight: HOLD, ready: true });
  pass(3.2);
  assert.deepEqual([started(second), second.rally!.seat], [2, 0], 'and they go down on one of their own');
  assert.equal(paid.length, 1);
});

test('a carried commander earns a vote through a lag spike, one left behind does not', async () => {
  const { ada, pass, over, counted } = await together({ ben: { ...FILES.ben, pledge: 'Dorset' } });
  pass(3);
  ada.flown = undefined;
  pass(2.1);
  Object.assign(over, { how: true, done: true, status: ['carried', 'left'] });
  pass(0.1);
  assert.deepEqual(
    counted[0]!.voters?.map(({ account }) => account),
    ['ada'],
  );
});

test('one who left or disconnected cannot leave a soldier to cast their vote', async () => {
  const { ada, ben, pass, over, counted, gone, arrives } = await together({ ben: { ...FILES.ben, pledge: 'Dorset' } });
  await arrives('odd');
  pass(1);
  ada.says({ down: null });
  gone(ben);
  Object.assign(over, { how: true, done: true, status: ['standing', 'standing'] });
  pass(0.1);
  assert.deepEqual(counted[0]!.voters, []);
});

test('a few turns and a heartbeat cannot stand in for playing half the mission', async () => {
  const { ada, pass, over, counted } = await together({ ben: { ...FILES.ben, pledge: 'Dorset' } });
  pass(0.4);
  ada.flown = undefined;
  pass(1.5);
  Object.assign(over, { how: true, done: true, status: ['standing', 'standing'] });
  pass(0.1);
  assert.deepEqual(
    counted[0]!.voters?.map(({ account }) => account),
    ['ben'],
  );
});

test('a slow war receipt from a previous flight cannot replace the next debrief', async () => {
  const slow = answerLater<{ moved: number; bar: number }>();
  let replies = 0;
  const { arrives, pass, over } = pads({}, {}, () =>
    ++replies === 1 ? slow.promise : Promise.resolve({ moved: -0.2, bar: 0.3 }),
  );
  const page = await arrives('ada', { flight: HOLD, ready: true });
  for (let round = 1; round <= 2; round++) {
    pass(3.2);
    assert.equal(page.rally!.start?.number, round);
    page.lands();
    pass(0.2);
    Object.assign(over, { done: true, how: true });
    pass(0.2);
    await settled();
    page.flown = undefined;
    page.says({ down: null, ready: false });
    pass(0.5);
    await settled();
    Object.assign(over, { done: false, how: null });
    if (round === 1) page.says({ flight: HOLD, ready: true });
  }
  assert.equal(page.rally!.told?.number, 2);
  slow.resolve({ moved: -0.1, bar: 0.4 });
  await settled();
  pass(0.1);
  assert.equal(page.rally!.told?.number, 2);
  assert.equal(page.rally!.told?.bar, 0.3);
});

test('the war counts a late report without replacing the next mission’s report', async () => {
  const { ada, ben, pass, over, counted, accounts } = await together();
  pass(1);
  accounts.deaf = 4;
  Object.assign(over, { how: true, done: true });
  for (let second = 0; second < 8; second++) {
    pass(1);
    await settled();
  }
  assert.equal(counted.length, 0);
  over.how = null;
  for (const page of [ada, ben]) page.says({ down: null, ready: true });
  pass(3.2);
  assert.equal(started(ada), 2);
  for (const page of [ada, ben]) page.lands();
  pass(0.2);
  over.how = true;
  pass(0.3);
  await settled();
  pass(0.1);
  assert.equal(ada.rally!.told?.number, 2);
  pass(10);
  await settled();
  pass(0.1);
  assert.equal(counted.length, 2);
  assert.equal(ada.rally!.told?.number, 2);
});
