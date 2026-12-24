import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CompanyPage } from '../../shared/rooms/companyForTests.ts';
import { markOf, padsOf } from '../../shared/rooms/rally.ts';
import { PLACEHOLDER_AWAY_MS } from '../../shared/rooms/roomHost.ts';
import { FILES, HOLD, pads, soldier, together } from './missionForTests.ts';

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
  assert.deepEqual([ben.rally!.led, ben.rally!.planned], [false, null], 'the rest wait for whoever leads');
  const ada = await arrives('ada');
  ada.says({ flight: HOLD });
  pass(0.1);
  for (const page of [ada, ben]) {
    assert.deepEqual(page.rally!.planned, { ...HOLD, day: 20_000, won: 0 });
    assert.deepEqual(
      page.rally!.commanders.map(({ account, name, pledge, ready }) => ({ account, name, pledge, ready })),
      [
        { account: 'ada', name: 'Harrow', pledge: 'Jovian', ready: false },
        { account: 'ben', name: 'Quill', pledge: null, ready: false },
      ],
    );
  }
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

test('a mission takes the soldiers on each commander’s pads, and tells of a file only what it is made from', async () => {
  const { arrives, pass } = pads();
  const crew = [soldier('Ada'), soldier('Wren', { call: 'fuck you' }), soldier('One too many')];
  const ada = await arrives('ada', { flight: HOLD, ready: true, crew });
  await arrives('ben', { ready: true, crew: [soldier('Ben', { gun: null }), soldier('Moss')] });
  pass(3.2);
  const { soldiers, manifest } = ada.rally!.start!;
  assert.deepEqual(
    soldiers.map(({ name, call, seat }) => [name, call, seat]),
    [
      ['Ada', 'Lark', 0],
      ['Ben', 'Lark', 1],
      ['Wren', 'Trooper', 0],
      ['Moss', 'Lark', 1],
    ],
  );
  const { commanders, mates } = JSON.parse(manifest) as { commanders: { saved: object }[]; mates: object[] };
  const { version, alias, starter, pledge } = FILES.ada;
  assert.deepEqual(commanders[0]!.saved, {
    ...{ version, alias, save: 'orbit', cleared: true, starter, pledge },
    armory: { foundry: starter, variant: 0, sight: 0 },
    intro: { seed: 0, vessel: 'Iron Vow', livery: 0, commander: true, rack: 0, ordnance: {}, brought: [] },
  });
  assert.equal(mates.length, 2);
});

test('each soldier of a shared mission is who their commander said, with their own health and gun', async () => {
  const { arrives, pass } = pads();
  const field = { handling: '', skill: '', habit: '', conditioning: 'C1', drills: [], bionics: [], effects: [] };
  const gun = { foundry: 'Jovian', variant: 2, sight: 0, perks: ['Momentum'] } as const;
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  await arrives('ben', { ready: true, crew: [soldier('Ben', { field, gun }), soldier('Moss', { field })] });
  pass(3.2);
  ada.lands();
  pass(0.5);
  const { p, soldier: own, squad } = ada.state();
  assert.deepEqual([p.hp, own.maxHp], [100, 100]);
  assert.deepEqual(
    squad.mates.map((mate) => mate.p.most),
    [110, 110],
  );
});

test('each commander goes down with the four pieces they brought, and a vessel’s own where they name others', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true, brought: ['beam', 'supply', 'barrage', 'boost'] });
  const ben = await arrives('ben', { ready: true, brought: ['beam', 'moth', 'nuke', 'boost'] });
  pass(3.2);
  for (const page of [ada, ben]) page.lands();
  pass(0.5);
  const brought = (page: CompanyPage) => page.state().brought.map(({ id }) => id);
  assert.deepEqual(brought(ada), ['beam', 'supply', 'barrage', 'boost']);
  assert.deepEqual(brought(ben), ['gatling', 'supply', 'strike', 'boost']);
});

test('a strike one commander calls is seen at work by the others, as another’s', async () => {
  const { arrives, pass } = pads();
  const brought = ['beam', 'supply', 'strike', 'boost'];
  const ada = await arrives('ada', { flight: HOLD, ready: true, brought });
  const ben = await arrives('ben', { ready: true });
  pass(3.2);
  for (const page of [ada, ben]) page.lands();
  pass(4);
  let calls = 0;
  pass(3, (page) => (page === ada && calls++ < 2 ? { acts: calls === 1 ? [{ call: 'beam' }] : ['ordnance'] } : {}));
  const seen = (page: CompanyPage) => page.state().works?.map(({ slot, anothers }) => [slot, !!anothers]);
  assert.deepEqual([seen(ada), seen(ben)], [[[7, false]], [[7, true]]]);
});

test('a mission is made from whatever is in a commander’s file', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  await arrives('odd', { ready: true, crew: [soldier('Odd', { gun: null })] });
  pass(3.2);
  ada.lands();
  assert.equal(ada.state().squad.mates.length, 1);
});

test('two commanders play one mission, each seeing the other where they went', async () => {
  const { ada, ben, pass } = await together();
  pass(3, (page) => ({ x: page === ada ? 1 : -1 }));
  pass(1);
  const [hers, theirs] = [ada.state(), ben.state()];
  assert.deepEqual([hers.squad.me, theirs.squad.me], [0, 1]);
  const apart = (one: number, other: number) => assert.ok(Math.abs(one - other) < 0.05, `${one} and ${other}`);
  apart(hers.squad.mates.find(({ slot }) => slot === 1)!.p.x, theirs.p.x);
  apart(theirs.squad.mates.find(({ slot }) => slot === 0)!.p.x, hers.p.x);
  assert.ok(hers.p.x - theirs.p.x > 6, 'they walked apart');
});

test('one who loses the room comes back to the mission where it is, with the run they had or a new one', async () => {
  const { ada, ben, pass, gone, arrives, restarts } = await together();
  pass(2);
  gone(ben);
  pass(20);
  const back = await arrives('ben');
  pass(0.1);
  assert.deepEqual([back.rally!.seat, back.rally!.start!.number], [1, 1]);
  back.takesOver(ben);
  back.follows();
  pass(2, () => ({ x: 1 }));
  gone(back);
  const anew = await arrives('ben');
  pass(0.1);
  anew.lands();
  pass(2, () => ({ x: 1 }));
  pass(1);
  const [hers, theirs] = [ada.state(), anew.state()];
  assert.ok(Math.abs(hers.t - theirs.t) < 0.5, `${hers.t} and ${theirs.t}`);
  assert.ok(Math.abs(hers.squad.mates.find(({ slot }) => slot === 1)!.p.x - theirs.p.x) < 0.05);
  assert.equal(restarts.count, 0);
});

test('a page whose ground came out otherwise is given the room’s', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  ada.says({ down: { mission: 1, ground: '', from: 0 } });
  pass(1);
  assert.equal(ada.sent, undefined, 'one still on its way is given none');
  ada.says({ down: { mission: 1, ground: 'another', from: 0 } });
  pass(0.1);
  assert.equal(ada.sent && markOf(ada.sent), ada.rally!.start!.ground);
  for (let turn = 0; turn < 9; turn++) {
    ada.sent = undefined;
    ada.says({ down: { mission: 1, ground: `another ${turn}`, from: 0 } });
    pass(0.1);
    if (turn > 1) assert.equal(ada.sent, undefined, 'and not over and over');
  }
  ada.lands();
  pass(1);
  assert.ok(ada.state().t > 0);
});

/** The number of the mission a page is told of. */
const started = (page: CompanyPage) => page.rally!.start?.number ?? null;

/** On the way to a mission or back to it, before the page has its ground. */
const bound = (mission: number) => ({ down: { mission, ground: '', from: 0 } });

test('a mission goes on for whoever drops out of it and comes back, though nobody else is on the ground', async () => {
  const { ada, ben, pass, gone, arrives } = await together();
  pass(1);
  for (const page of [ada, ben]) gone(page);
  pass(3);
  const [hers, theirs] = [await arrives('ada', bound(1)), await arrives('ben', bound(1))];
  pass(1);
  assert.deepEqual([started(hers), started(theirs)], [1, 1], 'both at once');
  theirs.says({ down: null });
  pass(1);
  gone(hers);
  pass(3);
  const back = await arrives('ada', bound(1));
  pass(1);
  assert.equal(started(back), 1, 'and the last one there');
  back.says({ down: null });
  pass(0.1);
  assert.equal(started(back), null);
});

test('those who are ready wait for one who is slow to come back, and not for good', async () => {
  const { ada, ben, pass } = await together();
  pass(1);
  // Ben's page still shows how a mission that is over ended.
  ben.says({ down: { mission: 0, ground: '', from: 0 } });
  ada.says({ down: null, ready: true });
  pass(20);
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
  pass(3.2);
  assert.equal(started(ada), 2, 'and those at the pads may go down again');
  ada.says({ down: { mission: 2, ground: '', from: 0 } });
  pass(11);
  ada.says({ down: null, ready: false });
  pass(0.1);
  assert.equal(ada.rally!.start, null);
});

test('a page is not taken for away at the pads, or on a mission that has yet to begin for it', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada');
  pass(PLACEHOLDER_AWAY_MS / 1000 + 5);
  assert.equal(ada.closed, null);
});

test('what is no word of a page’s is no message, and a mission that cannot be made is refused', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { ready: true });
  for (const place of ['nowhere/at-all', 'juniper/any words at all', 'aurum/amber-fall', 'juniper']) {
    ada.says({ flight: { ...HOLD, at: place } });
    pass(0.1);
    assert.deepEqual([ada.rally!.planned, ada.rally!.start, ada.rally!.count], [null, null, null], place);
  }
  ada.says({ flight: HOLD });
  pass(3.2);
  assert.ok(ada.rally!.start);
  ada.says({ squad: ['A'.repeat(200)] });
  assert.notEqual(ada.closed, null);
});
