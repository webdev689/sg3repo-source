import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf, now } from '../../shared/crew/crewForTests.ts';
import type { PersonalMarket } from '../../shared/crew/recruitRoster.ts';
import type { Supplies } from '../../shared/crew/supplies.ts';
import type { CompanyPage } from '../../shared/rooms/companyForTests.ts';
import { type Flight, padsOf } from '../../shared/rooms/rally.ts';
import { PLACEHOLDER_AWAY_MS } from '../../shared/rooms/roomHost.ts';
import { warWith } from '../../shared/war/warForTests.ts';
import { revised } from './missionOrders.ts';
import { BARREN, CAUSE, FILES, HOLD, WAR, idsOf, pads } from './missionForTests.ts';

test('pads are filled by the commanders in turn, whoever leads first', () => {
  assert.deepEqual([1, 2, 3, 4].map(padsOf), [
    [0, 0, 0, 0],
    [0, 1, 0, 1],
    [0, 1, 2, 0],
    [0, 1, 2, 3],
  ]);
});

test('a Company sees who is at the pads, and the mission is the one whoever leads chooses', async () => {
  const { arrives, pass } = pads();
  const ben = await arrives('ben', { flight: { ...HOLD, level: 4 } });
  pass(0.1);
  assert.equal(ben.rally!.planned, null, 'the rest wait for whoever leads');
  const ada = await arrives('ada');
  ada.says({ flight: HOLD });
  pass(0.1);
  for (const page of [ada, ben]) {
    assert.deepEqual(page.rally!.planned, { ...HOLD, day: 20_000, won: 0, cause: CAUSE });
    assert.deepEqual(
      page.rally!.commanders.map(({ account, name, pledge, ready }) => ({ account, name, pledge, ready })),
      [
        { account: 'ada', name: 'Harrow', pledge: 'Jovian', ready: false },
        { account: 'ben', name: 'Quill', pledge: null, ready: false },
      ],
    );
  }
});

test('a mission is no harder than the level of whoever leads opens, whatever their page asks', async () => {
  const { arrives, pass, pays } = pads();
  const chosen = async (credits: number, level: number) => {
    pays('ada', credits);
    const ada = await arrives('ada', { flight: { ...HOLD, level } });
    pass(0.1);
    const { planned } = ada.rally!;
    ada.leaves();
    return planned!.level;
  };
  assert.deepEqual(
    [await chosen(0, 4), await chosen(1140, 4), await chosen(3720, 4), await chosen(6600, 4), await chosen(6600, 0)],
    [1, 2, 3, 4, 0],
  );
});

test('they go down three seconds after everyone is ready, and one who thinks again stops it', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(1);
  assert.equal(ada.rally!.count, 3);
  const ben = await arrives('ben');
  pass(0.1);
  assert.equal(ada.rally!.count, null, 'one more has come to the pads');
  ben.says({ ready: true });
  pass(2);
  ben.says({ ready: false });
  pass(2);
  assert.deepEqual([ada.rally!.count, ada.rally!.start], [null, null]);
  ben.says({ ready: true });
  pass(1);
  ada.leaves();
  pass(5);
  assert.deepEqual([ben.rally!.count, ben.rally!.start], [null, null], 'nobody goes without whoever leads');
  const back = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  assert.deepEqual([back.rally!.seat, ben.rally!.seat], [0, 1]);
  assert.deepEqual(ben.rally!.start!.names, ['Harrow', 'Quill']);
});

test('the Company hears of the mission as whoever leads chooses it, wherever each of them is', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { at: 'vessel', flight: HOLD }),
    ben = await arrives('ben', { at: 'city', flight: { ...HOLD, level: 4 } });
  pass(0.1);
  assert.equal(ben.rally!.planned?.level, 1);
  assert.deepEqual(
    ben.rally!.commanders.map(({ name, leads, at }) => [name, leads, at]),
    [
      ['Harrow', true, 'vessel'],
      ['Quill', false, 'city'],
    ],
  );
  ben.says({ at: 'pads', ready: true, mark: { x: 5, z: 6 } });
  pass(40);
  assert.deepEqual([ada.rally!.count, ada.rally!.wait], [null, null], 'nobody goes without whoever leads');
  assert.deepEqual(ada.rally!.commanders.find(({ leads }) => !leads)!.mark, { x: 5, z: 6 });
  ada.says({ flight: null });
  pass(0.1);
  assert.deepEqual([ben.rally!.planned], [null], 'the landing site is no longer set');
  ada.says({ flight: HOLD });
  pass(0.1);
  ada.says({ at: 'pads', flight: null });
  pass(0.1);
  assert.equal(ben.rally!.planned?.at, HOLD.at, 'one at the pads has yet to say again');
});

/** Who a page has heard leads. */
const leading = (page: CompanyPage) => page.rally!.commanders.filter((each) => each.leads).map(({ name }) => name);

test('the Company hears who leads as soon as the room knows, before they set a landing site or come to the pads', async () => {
  const { arrives, pass, leads } = pads();
  leads(null);
  const ada = await arrives('ada', { at: 'vessel' }),
    ben = await arrives('ben');
  pass(2);
  assert.deepEqual([leading(ada), leading(ben)], [[], []]);
  leads('ada');
  pass(0.1);
  assert.deepEqual([leading(ada), leading(ben)], [['Harrow'], ['Harrow']]);
});

test('the Company hears who leads, and of the mission they chose, as soon as the room knows who does', async () => {
  const { arrives, pass, leads } = pads();
  leads(null);
  const ada = await arrives('ada', { at: 'vessel', flight: HOLD }),
    ben = await arrives('ben', { at: 'city' });
  pass(2);
  assert.deepEqual([ben.rally!.planned, leading(ben)], [null, []]);
  leads('ada');
  pass(0.1);
  assert.deepEqual([ben.rally!.planned?.at, leading(ben)], [HOLD.at, ['Harrow']]);
  leads('ben');
  pass(0.1);
  assert.deepEqual([leading(ada), leading(ben)], [['Quill'], ['Quill']]);
});

test('a page that is not on the mission hears next to nothing while nothing changes, and at once what does', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true }),
    ben = await arrives('ben', { at: 'city' });
  pass(34);
  ada.lands();
  pass(1);
  ben.sizes.length = 0;
  pass(10);
  assert.ok(ben.sizes.length >= 9 && ben.sizes.length <= 11, `${ben.sizes.length} messages, so the room is not lost`);
  assert.ok(Math.max(...ben.sizes) < 100, `${Math.max(...ben.sizes)} bytes`);
  ada.says({ down: null });
  pass(0.1);
  assert.equal(ben.rally!.commanders.find(({ leads }) => leads)!.down, false);
});

test('those at the pads wait a while for the rest of their Company, who are told how long', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD }),
    ben = await arrives('ben', { at: 'vessel' });
  pass(5);
  assert.equal(ben.rally!.wait, null);
  ada.says({ ready: true });
  pass(10);
  assert.deepEqual([ben.rally!.wait, ben.rally!.count, ben.rally!.start], [20, null, null]);
  ben.says({ at: 'pads' });
  pass(30);
  assert.deepEqual([ada.rally!.wait, ada.rally!.start], [null, null], 'one who has come is waited for');
  ben.says({ at: 'city' });
  pass(29);
  assert.deepEqual([ada.rally!.start], [null]);
  pass(4.2);
  assert.deepEqual([ada.rally!.start?.names, ben.rally!.seat], [['Harrow'], null]);
});

test('a mission takes those of each crew their commander put on the pads, and tells of a file only what it is made from', async () => {
  const [hers, theirs] = [crewOf(3, 'Harrow'), crewOf(2, 'Quill')];
  const market = {
    ...{ version: 1, patches: 0, pouch: true, patch: 2 },
    glyphs: [],
    outfits: [],
    weapons: [],
  } as const;
  hers.have((crew) => {
    crew.soldiers[1]!.call = 'fuck you';
    crew.market = { ...structuredClone(market), lastPurchase: 0 } as unknown as PersonalMarket;
  });
  const { arrives, pass } = pads({ ada: hers, ben: theirs });
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(hers) });
  await arrives('ben', { ready: true, squad: idsOf(theirs).reverse() });
  pass(3.2);
  const { soldiers, manifest } = ada.rally!.start!;
  const [one, two] = hers.crew().soldiers,
    [first, second] = theirs.crew().soldiers;
  assert.deepEqual(
    soldiers.map(({ name, call, seat }) => [name, call, seat]),
    [
      [one!.name, one!.call, 0],
      [second!.name, second!.call, 1],
      [two!.name, 'Trooper', 0],
      [first!.name, first!.call, 1],
    ],
  );
  const { commanders, mates } = JSON.parse(manifest) as { commanders: { saved: object }[]; mates: object[] };
  const { version, alias, starter, pledge } = FILES.ada;
  assert.deepEqual(commanders[0]!.saved, {
    ...{ version, alias, save: 'orbit', cleared: true, starter, pledge },
    armory: { foundry: starter, variant: 0, sight: 0 },
    supplies: { pouch: true, patch: 2 },
    intro: { seed: 0, vessel: 'Iron Vow', livery: 0, commander: true, rack: 0 },
  });
  assert.deepEqual((commanders[1]!.saved as { supplies?: Supplies }).supplies, { pouch: false, patch: 0 });
  assert.equal(mates.length, 2);
});

test('a commander with a crew goes down with it alone: nobody recovering, unarmed or not theirs, and never empty', async () => {
  const hers = crewOf(3, 'Harrow');
  const [one, two, three] = idsOf(hers) as [string, string, string];
  hers.have((crew) => {
    crew.soldiers[1]!.recoveryUntil = now + 60_000;
    crew.soldiers[2]!.weapon = '';
  });
  const { arrives, pass } = pads({ ada: hers });
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: [two, three, 's9-9'] });
  pass(4);
  assert.deepEqual([ada.rally!.start, ada.rally!.commanders[0]!.squad], [null, []]);
  ada.says({ squad: [two, one] });
  pass(3.2);
  assert.deepEqual(
    ada.rally!.start!.soldiers.map(({ name }) => name),
    [hers.crew().soldiers[0]!.name],
  );
});

test('each soldier of a shared mission is as their crew has them, with their own health and gun', async () => {
  const theirs = crewOf(2, 'Quill');
  theirs.have((crew) => {
    for (const person of crew.soldiers) {
      person['traits'] = [person.handling, person.skill, person.habit, 'C2'].filter(Boolean);
      person.conditioning = 'C2';
    }
  });
  const { arrives, pass } = pads({ ben: theirs });
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  await arrives('ben', { ready: true, squad: idsOf(theirs) });
  pass(3.2);
  const { soldiers } = ada.rally!.start!;
  assert.deepEqual(
    soldiers.map(({ gun }) => gun?.foundry ?? null),
    [null, 'Jovian', 'Jovian'],
    'a file without a crew or a gun of its own goes with the foundry’s first',
  );
  ada.lands();
  pass(0.5);
  const { p, soldier: own, squad } = ada.state();
  assert.deepEqual([p.hp, own.maxHp], [110, 110], 'an opening’s survivor is Sturdy');
  assert.deepEqual(
    squad.mates.map((mate) => mate.p.most),
    [95, 95],
  );
});

test('a mission is made from whatever is in a commander’s file', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  await arrives('odd', { ready: true });
  pass(3.2);
  ada.lands();
  assert.equal(ada.state().squad.mates.length, 1);
});

test('a page is not taken for away at the pads, or on a mission that has yet to begin for it', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada');
  pass(PLACEHOLDER_AWAY_MS / 1000 + 5);
  assert.equal(ada.closed, null);
});

test('what is no word of a page’s is no message, and a mission that cannot be made is refused', async () => {
  const { arrives, pass, wages } = pads();
  wages(warWith({ region: BARREN, attacker: 'Lattice', defender: 'Jovian' }, WAR.fronts[0]!));
  const ada = await arrives('ada', { ready: true });
  for (const place of ['nowhere/at-all', 'juniper/any words at all', 'aurum/amber-fall', 'juniper']) {
    ada.says({ flight: { ...HOLD, at: place } });
    pass(0.1);
    assert.deepEqual([ada.rally!.planned, ada.rally!.start, ada.rally!.count], [null, null, null], place);
  }
  ada.says({ flight: { ...HOLD, at: BARREN } });
  pass(3.2);
  assert.deepEqual([ada.rally!.refused, ada.rally!.start, ada.rally!.count], ['ground', null, null]);
  ada.says({ flight: HOLD });
  pass(3.2);
  assert.ok(ada.rally!.start);
  ada.says({ squad: ['A'.repeat(600)] });
  assert.notEqual(ada.closed, null);
});

test('nobody goes down where there is no front, nor to one that is not theirs, and it is theirs once it is', async () => {
  const { arrives, pass, wages } = pads();
  wages(null);
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(4);
  const { refused, planned, start } = ada.rally!;
  assert.deepEqual([refused, planned, start], [null, null, null], 'the war is not known yet, so nothing is said of it');
  wages(WAR);
  pass(3.2);
  assert.deepEqual([ada.rally!.refused, ada.rally!.start?.planned.cause], [null, CAUSE]);
  const between = pads();
  between.wages(warWith({ region: HOLD.at, attacker: 'Jovian', defender: 'Dorset' }));
  const flight: Flight = { ...HOLD, kind: 'conquest' };
  const lead = await between.arrives('ada', { flight });
  between.pass(0.1);
  assert.deepEqual([lead.rally!.refused, lead.rally!.planned?.cause?.sides?.theirs], [null, 'Dorset']);
  // Ben is pledged to nobody.
  const ben = await between.arrives('ben');
  between.pass(0.1);
  assert.equal(lead.rally!.refused, 'sides');
  between.gone(ben);
  between.pass(0.1);
  assert.equal(lead.rally!.refused, null);
});

test('whoever leads chooses for their own side before they or anyone else come to the pads', async () => {
  const { arrives, pass, wages } = pads();
  wages(warWith({ region: HOLD.at, attacker: 'Jovian', defender: 'Dorset' }));
  const ada = await arrives('ada', { at: 'vessel', flight: { ...HOLD, kind: 'conquest', level: 4 } });
  // Ben is pledged to nobody.
  const ben = await arrives('ben', { at: 'city' });
  pass(0.1);
  const { refused, planned } = ben.rally!;
  assert.deepEqual([refused, planned?.cause?.sides?.ours, planned?.level], [null, 'Jovian', 1]);
  wages(warWith());
  pass(0.1);
  assert.equal(ben.rally!.refused, 'quiet', 'the front has closed since');
  ada.says({ flight: null });
  pass(0.1);
  assert.equal(ben.rally!.planned, null);
});

test('a page that names no mission does not get its Company past a front that closed or takes sides', async () => {
  const { arrives, pass, wages } = pads();
  const ada = await arrives('ada', { flight: HOLD });
  pass(0.1);
  ada.says({ flight: null, ready: true });
  wages(warWith());
  pass(4);
  assert.deepEqual([ada.rally!.refused, ada.rally!.start], ['quiet', null]);
  const between = pads();
  between.wages(warWith({ region: HOLD.at, attacker: 'Jovian', defender: 'Dorset' }));
  const lead = await between.arrives('ada', { flight: { ...HOLD, kind: 'conquest' } });
  between.pass(0.1);
  lead.says({ flight: null, ready: true });
  await between.arrives('ben', { ready: true });
  between.pass(4);
  assert.deepEqual([lead.rally!.refused, lead.rally!.start], ['sides', null]);
});

test('a recorder found during countdown cannot send an already ready squad on a different order', async () => {
  const { arrives, pass, wages } = pads();
  const ada = await arrives('ada', { flight: { ...HOLD, kind: 'open' }, ready: true });
  pass(0.35);
  assert.ok(ada.rally!.locked && ada.rally!.count !== null);
  wages({ ...WAR, siteSerial: 1, aftermath: { [HOLD.at]: { intel: WAR.hour + 48, target: 1 } } });
  pass(4);
  assert.equal(ada.rally!.planned?.cause?.revision, 1);
  assert.equal(ada.rally!.start, null);
  assert.equal(ada.rally!.locked, false);
  assert.equal(ada.rally!.count, null);
  ada.says({ locked: false, ready: false });
  pass(0.1);
  ada.says({ locked: true, ready: true });
  pass(0.3);
  assert.ok(ada.rally!.locked && ada.rally!.count !== null);
});

test('four clients share a recorder hunt and reconnect to it after the target has expired at home', async () => {
  const { arrives, pass, wages, gone, restarts } = pads(
    {},
    { cal: { ...FILES.ben, alias: 'River' }, dex: { ...FILES.ben, alias: 'Low' } },
  );
  wages({ ...WAR, siteSerial: 9, aftermath: { [HOLD.at]: { intel: WAR.hour + 1, target: 9 } } });
  const ada = await arrives('ada', { flight: { ...HOLD, kind: 'open' } });
  const ben = await arrives('ben');
  const cal = await arrives('cal');
  const dex = await arrives('dex');
  const squad = [ada, ben, cal, dex];
  for (const page of squad) page.says({ ready: true });
  pass(3.25);
  assert.equal(ada.rally!.start?.soldiers.length, 4);
  for (const page of squad) page.lands();
  pass(0.3);
  const check = (page: CompanyPage) => {
    assert.equal(page.rally!.start?.planned.cause?.revision, 9);
    assert.equal(page.rally!.start?.ground, ada.rally!.start?.ground);
    const sortie = page.state().sortie;
    assert.equal(sortie?.order, 7);
    assert.deepEqual(
      sortie?.jobs.map((job) => !!job.locked),
      [false, false, true],
    );
  };
  squad.forEach(check);
  gone(cal);
  wages({ ...WAR, hour: WAR.hour + 1, siteSerial: 9, aftermath: {} });
  pass(0.25);
  const back = await arrives('cal');
  assert.equal(back.rally!.seat, 2);
  back.lands();
  pass(0.5);
  check(back);
  check(ada);
  assert.equal(restarts.count, 0);
});

test('every ready seat must stand down after a new recorder order, even if the leader immediately relocks it', async () => {
  const { arrives, pass, wages } = pads();
  const lead = await arrives('ada', { flight: { ...HOLD, kind: 'open' }, ready: true });
  const wing = await arrives('ben', { ready: true, locked: false });
  pass(0.2);
  assert.equal(lead.rally!.count, 3);
  wages({ ...WAR, siteSerial: 3, aftermath: { [HOLD.at]: { intel: WAR.hour + 48, target: 3 } } });
  pass(0.1);
  assert.ok(lead.rally!.commanders.every((seat) => seat.review));
  lead.says({ locked: false });
  lead.says({ locked: true });
  pass(0.2);
  assert.equal(lead.rally!.locked, false, 'relocking on a stale ready message does not count as reviewing it');
  lead.says({ locked: false, ready: false });
  lead.says({ locked: true, ready: true });
  pass(4);
  assert.equal(lead.rally!.locked, true);
  assert.equal(wing.rally!.start, null);
  assert.equal(wing.rally!.count, null);
  assert.equal(lead.rally!.commanders[1]?.ready, false, 'the rest of the squad can see who is still reviewing');
  assert.equal(wing.rally!.commanders[1]?.ready, true, 'the wing hears its ready message was for the old order');
  assert.deepEqual(
    wing.rally!.commanders.map((seat) => !!seat.review),
    [false, true],
  );
  wing.says({ ready: false });
  wing.says({ ready: true });
  pass(0.2);
  assert.equal(lead.rally!.count, 3);
  assert.ok(lead.rally!.commanders.every((seat) => !seat.review));
});

test('when the brief is withdrawn, the old ready signal cannot carry over to an Expedition', async () => {
  const { arrives, pass } = pads();
  const lead = await arrives('ada', { flight: HOLD, ready: true });
  const wing = await arrives('ben', { ready: true, locked: false });
  pass(0.2);
  assert.equal(wing.rally!.count, 3);
  lead.says({ at: 'vessel', flight: null, ready: false, locked: false });
  lead.says({ at: 'pads', flight: { ...HOLD, kind: 'expedition' }, ready: true, locked: true });
  pass(0.2);
  assert.equal(wing.rally!.planned?.kind, 'expedition');
  assert.equal(wing.rally!.count, null);
  assert.ok(wing.rally!.commanders[1]?.review);
  wing.says({ ready: false });
  wing.says({ ready: true });
  pass(0.2);
  assert.equal(wing.rally!.count, 3);
});

test('a Conquest blocked by a missing pledge cannot reopen on a different front with the old lock', async () => {
  const { arrives, pass, wages, gone } = pads();
  const front = { region: HOLD.at, attacker: 'Jovian', defender: 'Dorset' } as const;
  wages(warWith(front));
  const lead = await arrives('ada', { flight: { ...HOLD, kind: 'conquest' }, ready: true });
  pass(0.2);
  assert.equal(lead.rally!.count, 3);
  const wing = await arrives('ben');
  pass(0.2);
  assert.equal(lead.rally!.refused, 'sides');
  wages(warWith({ ...front, opened: WAR.hour + 1 }));
  pass(0.2);
  gone(wing);
  pass(0.2);
  assert.equal(lead.rally!.refused, null);
  assert.equal(lead.rally!.planned?.cause?.front, WAR.hour + 1);
  assert.equal(lead.rally!.locked, false);
  assert.equal(lead.rally!.count, null);
  lead.says({ locked: false, ready: false });
  lead.says({ locked: true, ready: true });
  pass(0.2);
  assert.equal(lead.rally!.count, 3);
});

test('the leader’s late victory advances just one survey without accepting new orders', () => {
  const prior = { ...HOLD, day: 20_000, won: 3, cause: CAUSE };
  const next = { ...prior, won: 4 };
  assert.equal(revised(prior, next, true), false);
  assert.equal(revised(prior, next, false), true);
  assert.equal(revised(prior, { ...next, won: 5 }, true), true);
  const newFront = { ...CAUSE, front: CAUSE.front + 1 };
  const newOrders = { ...CAUSE, field: { ...CAUSE.field, after: 1 } };
  for (const cause of [newFront, newOrders, null]) assert.equal(revised(prior, { ...next, cause }, true), true);
  assert.equal(prior.won, 3);
});
