import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pilot } from '../../shared/commanders.ts';
import { crewOf } from '../../shared/crew/crewForTests.ts';
import { openingRecruit } from '../../shared/crew/recruitRoster.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { realClock } from '../../shared/rooms/clock.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { sayOf, SILENT } from '../../shared/rooms/rally.ts';
import { warWith } from '../../shared/war/warForTests.ts';
import { pilot, POPULATION, startWatch } from '../accounts/commandPopulation.ts';
import { FILES, HOLD, idsOf, pads, WAR } from './missionForTests.ts';
import { type Flown, Loans } from './missionGuests.ts';
import { MissionOrders } from './missionOrders.ts';
import { reliefOf, reserves } from './missionRelief.ts';
import { equipmentOf } from './missionSeats.ts';
import { arrivedOf, goersOf } from './missionWords.ts';

const medic: Pilot = {
  ...{ id: 'p42', seed: 42, name: 'Ash', level: 17, vessel: 'Salt', union: 'North', task: 'Ready' },
  ...{ planet: 'Raum', online: true, sorties: 29, wins: 7, modules: 2, kit: 3, wing: 'Echo', listing: '' },
  pledge: 'Jovian',
  role: 'Medic',
  trait: 'Loyal',
};
const scout: Pilot = { ...medic, id: 'p43', name: 'Reed', role: 'Scout', trait: 'Bold', seed: 43 };
const gunner: Pilot = { ...medic, id: 'p44', name: 'Dale', role: 'Gunner', seed: 44 };
const engineer: Pilot = { ...medic, id: 'p45', name: 'Gray', role: 'Engineer', seed: 45 };
const relief = [medic, scout, gunner];

test('the room issues a persistent soldier for each AI and filters duplicates and the opposing side', () => {
  const team = reliefOf([null, {}, { ...medic, kit: 99 }, medic, medic, { ...scout, pledge: 'Dorset' }]);
  assert.equal(team.length, 2);
  assert.deepEqual(team[0], reliefOf([medic])[0]);
  assert.equal(team[0]!.field?.skill, 'F1');
  assert.deepEqual(team[0]!.field?.drills, ['Rescue']);
  const sent = openingRecruit('Ash', { seed: medic.seed, points: 43 });
  assert.deepEqual([team[0]!.name, team[0]!.call], [sent.name, sent.call], 'a starfarer goes down as themself');
  assert.equal(team[0]!.relief?.name, 'Ash');
  assert.equal(reliefOf([{ ...medic, id: 'p1499' }])[0]?.relief?.id, 'p1499');
  assert.deepEqual(reliefOf([{ ...medic, id: 'p1500' }]), []);
  for (const kit of [0, 1, 2, 3, 4]) {
    const gun = reliefOf([{ ...medic, kit, level: 20 }])[0]!.gun!;
    assert.equal(gun.perks?.length, kit, 'the pilot brings the same grade as their service record');
  }
  assert.equal(team[1]!.gun?.variant, 5);
  assert.deepEqual(reserves(team, 'Jovian').relief, [team[0]]);
  assert.deepEqual(reserves(team, 'Crimson'), {});
  assert.deepEqual(sayOf(JSON.stringify({ ...SILENT, relief })), SILENT);
  assert.deepEqual(arrivedOf(JSON.stringify({ file: JSON.stringify({ ...FILES.ada, relief }) }), 0).relief, []);
});

test('legacy rooms can replay every pilot’s prior faction, role, grade and unlocked traits', () => {
  const records = startWatch();
  assert.equal(records.length, POPULATION);
  const roles = new Set<string>();
  const grades = new Set<number>();
  for (const [index, record] of records.entries()) {
    // Reproduce the pre-inventory checkpoint. A new pilot has no grade until actual issue.
    assert.equal(record.kit, 0);
    record.kit = Math.floor(record.sorties / 52);
    const member = pilot(index, record, 0);
    const deployed = reliefOf([member])[0]!;
    const { id, role, trait, kit, level, pledge, name } = member;
    assert.deepEqual(deployed.relief, { id, name, role, trait, level, kit });
    assert.notEqual(deployed.call, name);
    assert.equal(deployed.faction, pledge);
    assert.equal(deployed.gun?.foundry, pledge);
    assert.equal(deployed.gun?.perks?.length, Math.min(kit, Math.floor(level / 5)));
    assert.equal(deployed.gun?.tuning?.damage ?? 0, Math.min(level, 20) - 1);
    roles.add(role);
    grades.add(kit);
  }
  assert.equal(roles.size, 4);
  assert.equal(grades.size, 5);
});

test('only the account service may assign relief, and a withdrawn invitation invalidates the countdown', async () => {
  const read = (assigned: Pilot[]) =>
    JSON.stringify({ slot: 0, file: JSON.stringify(FILES.ada), crew: null, relief: assigned });
  const fresh = arrivedOf(read(relief), 0);
  const seat = { ...fresh, account: 'ada', options: 0, say: SILENT, goers: goersOf(fresh, []) };
  const check = (assigned: Pilot[]) =>
    equipmentOf(
      [seat],
      () => Promise.resolve(read(assigned)),
      () => 0,
    );
  assert.equal((await check(relief))(), false);
  assert.equal((await check([{ ...medic, kit: 0 }, scout, gunner]))(), true, 'the same pilot brings different kit');
  assert.equal((await check([]))(), true);
  assert.deepEqual(seat.relief, []);
  assert.equal(seat.goers.length, 1);
});

test('an AI never displaces selected crew or gains a human seat, cargo, vote or reward', async () => {
  const crew = crewOf(2, 'Harrow');
  const { arrives, pass, over, counted, paid } = pads({ ada: crew }, {}, undefined, undefined, relief);
  const ada = await arrives('ada', { flight: HOLD, squad: idsOf(crew), ready: true });
  pass(3.3);
  const { soldiers, names, manifest } = ada.rally!.start!;
  assert.deepEqual(names, ['Harrow']);
  assert.deepEqual(
    soldiers.map((one) => one.relief?.id),
    [undefined, undefined, medic.id, scout.id],
  );
  assert.deepEqual(
    soldiers.map((one) => one.relief?.level),
    [undefined, undefined, 17, 17],
    'an AI commander without a seat brings the level of their own record',
  );
  assert.ok(!manifest.includes(medic.id));
  assert.match(manifest, /"role":"Medic"/);
  ada.lands();
  pass(1);
  assert.equal(ada.state().squad.mates.length, 3);
  over.how = over.done = true;
  pass(0.5);
  assert.deepEqual(
    paid.map((each) => each.account),
    ['ada'],
  );
  const receipt = paid[0]!;
  assert.deepEqual(receipt.relief, [medic.id, scout.id]);
  assert.deepEqual(receipt.reliefPads, [2, 3]);
  const trusted = sortieOf(receipt.sortie);
  assert.ok(trusted);
  assert.deepEqual(
    trusted.cargo?.map((pack) => pack.id),
    idsOf(crew),
  );
  assert.deepEqual(
    trusted.team.map((sent) => sent.id),
    [...idsOf(crew), 'other-2', 'other-3'],
  );
  assert.deepEqual(counted[0]?.pledges, ['Jovian']);
  assert.ok(counted[0]?.voters?.every((one) => one.account === 'ada'));
});

test('a human joins during countdown and retakes their own seat after disconnect with the same relief', async () => {
  const files = {
    ada: { ...FILES.ada, haul: { bank: { credits: 435 } }, title: 9, titles: [15, 9] },
    ben: { ...FILES.ben, haul: { bank: { credits: 150 } }, title: 12, titles: [9] },
  };
  const { arrives, pass, gone, restarts } = pads({}, files, undefined, undefined, relief);
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(1);
  assert.ok(ada.rally!.count);
  const ben = await arrives('ben');
  pass(0.2);
  assert.equal(ada.rally!.count, null);
  ben.says({ ready: true });
  pass(3.3);
  const start = ada.rally!.start!;
  assert.deepEqual(start.names, ['Harrow', 'Quill']);
  assert.deepEqual(start.badges, [
    { level: 3, title: 'Signal Keeper', account: 'ada' },
    { level: 2, account: 'ben' },
  ]);
  assert.deepEqual(
    start.soldiers.map((one) => one.relief?.id),
    [undefined, undefined, medic.id, scout.id],
  );
  for (const person of [ada, ben]) person.lands();
  pass(0.4);
  gone(ben);
  pass(2.5);
  const back = await arrives('ben');
  assert.equal(back.rally!.seat, 1);
  assert.equal(back.rally!.start!.receipt, start.receipt);
  assert.deepEqual(back.rally!.start!.badges, start.badges);
  assert.deepEqual(back.rally!.start!.soldiers, start.soldiers);
  back.lands();
  pass(1);
  assert.equal(back.state().squad.mates.length, 3);
  assert.equal(restarts.count, 0);
});

test('four humans take every pad and a private launch stays private', async () => {
  const files = { cal: { ...FILES.ben, alias: 'River' }, dex: { ...FILES.ben, alias: 'Low' } };
  const { arrives, pass } = pads({}, files, undefined, undefined, relief);
  const lead = await arrives('ada', { flight: HOLD, ready: true });
  for (const who of ['ben', 'cal', 'dex']) await arrives(who, { ready: true });
  pass(3.3);
  assert.equal(lead.rally!.start!.names.length, 4);
  assert.ok(lead.rally!.start!.soldiers.every((one) => !one.relief));
  const local = pads();
  const solo = await local.arrives('ada', { flight: HOLD, ready: true });
  local.pass(3.3);
  assert.equal(solo.rally!.start!.soldiers.length, 1);
});

test('an authenticated Company member can take a live AI body and reconnect without borrowing a career', async () => {
  const crew = crewOf(2, 'Harrow');
  const updates: [string, string[]][] = [];
  const room = pads(
    { ada: crew },
    { ben: { ...FILES.ben, haul: { bank: { credits: 435 } }, title: 15, titles: [15] } },
    undefined,
    undefined,
    [{ ...medic, union: 'Field Unit [UNIT]' }, scout, gunner],
    ({ account, slot }) => Promise.resolve(account === 'ben' && slot === 0),
    { seated: (receipt, inactive) => Promise.resolve(void updates.push([receipt, inactive])) },
  );
  const { arrives, pass, gone, paid, counted, over, restarts } = room;
  const ada = await arrives('ada', { flight: HOLD, squad: idsOf(crew), ready: true });
  pass(3.3);
  const start = ada.rally!.start!;
  assert.equal(start.reserveFrom, 1);
  assert.deepEqual(start.tags, ['', 'UNIT', '']);
  assert.deepEqual(start.names, ['Harrow', 'Ash', 'Reed']);
  assert.deepEqual(start.badges, [{ level: 1, account: 'ada' }, { level: 17 }, { level: 17 }]);
  const { commanders } = JSON.parse(start.manifest) as { commanders: { saved: { alias?: string } }[] };
  assert.deepEqual(
    commanders.map(({ saved }) => saved.alias),
    start.names,
    'the rules know each seat by the commander, never by the starfarer they sent',
  );
  assert.deepEqual(
    start.soldiers.map((soldier) => soldier.seat),
    [0, 1, 2, 0],
  );
  ada.lands();
  pass(1);
  const ben = await arrives('ben');
  assert.equal(ben.rally!.canRelieve, true, 'the first bulletin offers the opening');
  pass(1.1);
  assert.equal(ben.rally!.seat, null);
  const borrowed = () => ada.state().squad.mates.find(({ seat }) => seat === 1)!;
  assert.ok(borrowed().automated);
  assert.equal(ben.rally!.canRelieve, true);
  ben.reinforce(crypto.randomUUID());
  await settled();
  pass(0.1);
  assert.equal(ben.rally!.seat, null, 'stale requests cannot follow another flight');
  ben.reinforce(start.receipt!);
  await settled();
  pass(0.1);
  assert.equal(ben.rally!.seat, 1);
  assert.equal(ada.rally!.start!.names[1], 'Quill');
  assert.equal(ada.rally!.start!.tags?.[1], '');
  const occupied = [{ level: 1, account: 'ada' }, { level: 3, title: 'Dust Walker', account: 'ben' }, { level: 17 }];
  assert.deepEqual(ada.rally!.start!.badges, occupied);
  assert.deepEqual(ada.rally!.start!.soldiers, start.soldiers, 'the body keeps its own name whoever plays it');
  assert.equal(ben.rally!.start!.manifest, start.manifest, 'the replay still starts with the same soldiers');
  ben.lands();
  pass(1);
  assert.equal(ben.state().squad.me, 1);
  assert.ok(ben.state().t > 2, 'caught up to the flight in progress');
  assert.equal(borrowed().away, false);
  assert.ok(!borrowed().automated);
  gone(ben);
  pass(2.5);
  assert.ok(borrowed().automated);
  assert.deepEqual(ada.rally!.start!.names, start.names, 'the AI takes the controls while the link is lost');
  assert.deepEqual(ada.rally!.start!.tags, start.tags);
  assert.deepEqual(ada.rally!.start!.badges, start.badges);
  const back = await arrives('ben');
  assert.equal(back.rally!.seat, 1);
  assert.deepEqual(back.rally!.start!.names, start.names, 'the AI stays in control until the guest boards');
  assert.deepEqual(back.rally!.start!.badges, start.badges);
  back.lands();
  pass(1);
  assert.equal(back.state().squad.me, 1);
  assert.equal(borrowed().away, false);
  assert.equal(ada.rally!.start!.names[1], 'Quill');
  assert.deepEqual(ada.rally!.start!.badges, occupied);
  assert.deepEqual(updates, [
    [start.receipt, [medic.id]],
    [start.receipt, []],
    [start.receipt, [medic.id]],
  ]);
  const before = back.state().t;
  ada.says({ down: null, at: 'vessel' });
  pass(1.2);
  assert.ok(back.state().t > before + 0.8, 'the last player still on the ground keeps the mission running');
  assert.equal(back.rally!.start?.receipt, start.receipt);
  assert.equal(paid.length, 0);
  assert.equal(restarts.count, 0);
  over.how = over.done = true;
  pass(0.4);
  assert.deepEqual(
    paid.map(({ account }) => account),
    ['ada'],
  );
  assert.deepEqual(
    paid[0]!.sortie.cargo?.map(({ id }) => id),
    idsOf(crew),
  );
  assert.ok(counted[0]?.voters?.every((voter) => voter.account === 'ada'));
});

test('claims compete for the last seat only after the current Company confirms membership', async () => {
  const files = { cal: { ...FILES.ben, alias: 'River' }, dex: { ...FILES.ben, alias: 'Low' } };
  const { arrives, pass } = pads({}, files, undefined, undefined, [medic], ({ account }) =>
    Promise.resolve(account !== 'dex'),
  );
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.3);
  ada.lands();
  const receipt = ada.rally!.start!.receipt!;
  const ben = await arrives('ben');
  const cal = await arrives('cal');
  const dex = await arrives('dex');
  pass(1.2);
  dex.reinforce(receipt);
  await settled();
  pass(0.1);
  assert.equal(dex.rally!.seat, null);
  for (const person of [ben, cal]) person.reinforce(receipt);
  await settled();
  pass(0.1);
  const seated = [ben, cal].filter((each) => each.rally!.seat === 1);
  assert.equal(seated.length, 1);
  for (const page of [ben, cal, dex]) assert.ok(!page.rally!.canRelieve);
  assert.equal(ada.rally!.seat, 0);
});

test('a membership answer after disconnect cannot reserve a seat for another socket', async () => {
  let answer!: (allowed: boolean) => void;
  const allowed = new Promise<boolean>((accept) => {
    answer = accept;
  });
  const { arrives, pass, gone } = pads({}, {}, undefined, undefined, [medic], () => allowed);
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.3);
  ada.lands();
  const ben = await arrives('ben');
  pass(1.1);
  assert.ok(ben.rally!.canRelieve);
  ben.reinforce(ada.rally!.start!.receipt!);
  gone(ben);
  const back = await arrives('ben');
  answer(true);
  await settled();
  pass(0.2);
  assert.equal(back.rally!.seat, null);
  assert.equal(ada.rally!.start!.names[1], 'Ash');
});

test('only deployed pilots are reserved, once per receipt even on retry, through the last payment', async () => {
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  const reservations: string[] = [];
  const released: string[] = [];
  const crew = crewOf(2, 'Harrow');
  const room = pads({ ada: crew }, {}, undefined, orders, relief, undefined, {
    reserve: (receipt, leader, pilots) => {
      reservations.push(receipt);
      assert.deepEqual(leader, { account: 'ada', slot: 0 });
      assert.deepEqual(pilots, [medic.id, scout.id]);
      if (reservations.length === 1) return Promise.reject(new Error('first response dropped'));
      return Promise.resolve(true);
    },
    release: (receipt) => Promise.resolve(void released.push(receipt)),
  });
  const ada = await room.arrives('ada', { flight: HOLD, squad: idsOf(crew), ready: true });
  room.pass(3.3);
  await settled();
  room.pass(0.2);
  const id = ada.rally!.start!.receipt!;
  assert.deepEqual(reservations, [id, id]);
  assert.deepEqual(released, []);
  ada.lands();
  room.pass(0.5);
  room.over.how = room.over.done = true;
  room.pass(0.2);
  assert.equal(room.paid[0]?.sortie.id, id);
  assert.deepEqual(released, []);
  await settled();
  assert.deepEqual(released, [id]);
});

test('a competing claim stops launch and leaves the pad open for a fresh decision', async () => {
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  let attempted = '';
  const released: string[] = [];
  const room = pads({}, {}, undefined, orders, [medic], undefined, {
    reserve: (receipt) => {
      attempted = receipt;
      return Promise.resolve(false);
    },
    release: (receipt) => Promise.resolve(void released.push(receipt)),
  });
  const ada = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  await settled();
  room.pass(0.3);
  assert.ok(attempted);
  assert.equal(ada.rally!.start, null);
  assert.equal(ada.rally!.count, null);
  assert.equal(ada.rally!.locked, false);
  assert.deepEqual(released, [attempted]);
});

test('a late reservation after a countdown is cancelled cannot launch or hold the pilot', async () => {
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  let grant!: () => void;
  const pending = new Promise<boolean>((resolve) => {
    grant = () => resolve(true);
  });
  const held = new Set<string>();
  const room = pads({}, {}, undefined, orders, [medic], undefined, {
    reserve: async (receipt) => {
      await pending;
      held.add(receipt);
      return true;
    },
    release: (receipt) => Promise.resolve(void held.delete(receipt)),
  });
  const ada = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  ada.says({ ready: false });
  grant();
  await settled();
  room.pass(0.5);
  assert.equal(ada.rally!.start, null);
  assert.equal(held.size, 0);
});

test('a voluntary return frees the same living AI for another member without touching a personal seat', async () => {
  const files = { cal: { ...FILES.ben, alias: 'River' } };
  const { arrives, pass, over, paid, restarts } = pads({}, files, undefined, undefined, [engineer], () =>
    Promise.resolve(true),
  );
  const lead = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.3);
  lead.lands();
  const ben = await arrives('ben');
  const cal = await arrives('cal');
  const start = lead.rally!.start!;
  pass(1.2);
  ben.reinforce(start.receipt!);
  await settled();
  pass(0.1);
  ben.lands();
  pass(1);
  assert.equal(ben.state().squad.me, 1);
  assert.ok(!cal.rally!.canRelieve);
  ben.says({ at: 'vessel', down: null });
  pass(1.2);
  assert.equal(ben.rally!.seat, null);
  assert.deepEqual(lead.rally!.start!.names, ['Harrow', 'Gray']);
  assert.ok(cal.rally!.canRelieve);
  cal.reinforce(start.receipt!);
  await settled();
  pass(0.1);
  cal.lands();
  pass(1);
  assert.equal(cal.state().squad.me, 1);
  assert.deepEqual(lead.rally!.start!.names, ['Harrow', 'River']);
  assert.equal(lead.rally!.start!.manifest, start.manifest);
  assert.equal(lead.rally!.seat, 0);
  over.how = over.done = true;
  pass(0.3);
  assert.deepEqual(
    paid.map(({ account }) => account),
    ['ada'],
  );
  assert.equal(restarts.count, 0);
});

for (const kind of ['open', 'conquest', 'expedition'] as const) {
  test(`the ${kind} squad fields three AI roles and admits only eligible members`, async () => {
    const files = { cal: { ...FILES.ada, alias: 'River' } };
    const { arrives, pass, wages, paid, over, counted, restarts } = pads(
      {},
      files,
      undefined,
      undefined,
      [engineer, scout, gunner],
      () => Promise.resolve(true),
    );
    if (kind === 'conquest') wages(warWith({ region: HOLD.at, attacker: 'Jovian', defender: 'Dorset' }));
    const lead = await arrives('ada', { flight: { ...HOLD, kind }, ready: true });
    pass(3.3);
    const start = lead.rally!.start!;
    assert.equal(start.planned.kind, kind);
    assert.deepEqual(
      start.soldiers.map(({ relief }) => relief?.role),
      [undefined, 'Engineer', 'Scout', 'Gunner'],
    );
    lead.lands();
    const cal = await arrives('cal');
    const ben = await arrives('ben');
    pass(1.2);
    assert.equal(lead.state().squad.mates.length, 3);
    assert.equal(!!ben.rally!.canRelieve, kind !== 'conquest');
    if (kind === 'conquest') {
      ben.reinforce(start.receipt!);
      await settled();
      pass(0.1);
      assert.equal(ben.rally!.seat, null);
    }
    assert.ok(cal.rally!.canRelieve);
    cal.reinforce(start.receipt!);
    await settled();
    pass(0.1);
    cal.lands();
    pass(1);
    assert.equal(cal.state().squad.me, 1);
    assert.deepEqual(lead.rally!.start!.names, ['Harrow', 'River', 'Reed', 'Dale']);
    over.how = over.done = true;
    pass(0.3);
    assert.deepEqual(
      paid.map(({ account }) => account),
      ['ada'],
    );
    assert.deepEqual(paid[0]!.relief, [engineer.id, scout.id, gunner.id]);
    assert.deepEqual(counted[0]?.pledges, ['Jovian']);
    assert.equal(restarts.count, 0);
  });
}

test('an unboarded, disconnected or stalled guest cannot hold a place forever with heartbeats alone', async () => {
  const fresh = arrivedOf(JSON.stringify({ slot: 0, file: JSON.stringify(FILES.ben) }), 0);
  const guest = { ...fresh, account: 'ben', username: 'Briar', options: 0, say: SILENT, goers: goersOf(fresh, []) };
  const receipt = crypto.randomUUID();
  let turns = 0;
  const loans = new Loans();
  const flight = {
    clock: 1,
    start: {
      receipt,
      reserveFrom: 1,
      names: ['Harrow', 'Ash'],
      soldiers: [null, ...reliefOf([medic])],
      planned: {},
    },
    seats: [],
    left: new Set<number>(),
    door: { result: () => '{"joinable":2}', received: () => turns, leave: () => undefined },
  } as unknown as Flown;
  const advance = (ticks: number) => {
    flight.clock += ticks;
    loans.refresh(flight, [guest], 60);
  };
  const claim = () =>
    loans.claim(
      flight,
      guest,
      receipt,
      () => Promise.resolve(true),
      (millis, fire) => realClock.after(millis, fire),
      () => flight.clock * 1000,
      () => true,
    );
  advance(1);
  assert.ok(await claim());
  assert.equal(flight.start.badges?.[1]?.account, 'Briar', 'only the public username follows a borrowed seat');
  advance(60);
  assert.equal(loans.seatOf(flight, guest), -1);
  assert.deepEqual(flight.start.names, ['Harrow', 'Ash']);
  assert.deepEqual(flight.start.badges?.[1], { level: 17 }, 'the commander back at the controls wears their own');
  assert.ok(await claim());
  loans.board(flight, 1);
  turns++;
  advance(59);
  advance(59);
  assert.equal(loans.seatOf(flight, guest), 1, 'fresh inputs renew the loan');
  advance(1);
  assert.equal(loans.seatOf(flight, guest), -1, 'an idle input stream expires');
  assert.ok(await claim());
  loans.leave(flight, 1);
  advance(59);
  assert.equal(loans.seatOf(flight, guest), 1);
  assert.equal(loans.seatOf(flight, { ...guest, slot: 2 }), -1);
  advance(1);
  assert.equal(loans.seatOf(flight, guest), -1);
  assert.equal(loans.count, 0);
  assert.ok(loans.offered(flight, guest));
});
