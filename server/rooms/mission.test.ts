import { makeGround } from '#ground';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CompanyPage } from '../../shared/rooms/companyForTests.ts';
import { type CompanyDoor, openCompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { STEP_MS, SavesForTests, hosted, settled } from '../../shared/rooms/hostForTests.ts';
import { type Flight, type MakeGround, type Say, type Soldier, markOf, padsOf } from '../../shared/rooms/rally.ts';
import { PLACEHOLDER_AWAY_MS, WAITS_MS } from '../../shared/rooms/roomHost.ts';
import { ROOM_WASM } from '../../shared/rooms/roomWasmForTests.ts';
import { perksOf } from '../../shared/war/perks.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';
import type { Result, War } from '../../shared/war/war.ts';
import { openMissionDoor } from './mission.ts';

const HOLD: Flight = { at: 'juniper/sower-fen', kind: 'hold', level: 1, drop: null };
/** Where no ground can be made. */
const BARREN = 'tern/cold-harbor';
const made = new Map<string, ReturnType<MakeGround>>();
/** Every page and the room make a mission's ground themselves; here each is made once. */
const ground: MakeGround = (planned) => {
  if (planned.at === BARREN) return null;
  const key = JSON.stringify(planned);
  if (!made.has(key)) made.set(key, makeGround(planned));
  return made.get(key)!;
};

const soldier = (name: string, change: Partial<Soldier> = {}): Soldier => ({
  ...{ name, call: 'Lark', faction: 'Jovian', seed: 7, points: 3 },
  ...{ gun: { foundry: 'Jovian', variant: 2, sight: 0 }, field: null },
  ...change,
});
const FILES = {
  ada: { version: 3, alias: 'Harrow', save: 'pad', starter: 'Jovian', pledge: 'Jovian', planet: 'Raum', tags: 6 },
  ben: { version: 3, alias: 'Quill', save: 'pad', starter: 'Dorset' },
  odd: { alias: 'x', starter: 'Jovian', pledge: 5, armory: 'none', haul: [], look: 7, intro: 'no' },
};

/** The Lattice comes for where every mission here is, which anyone may meet. */
const WAR = warWith({ region: HOLD.at, attacker: 'Lattice', defender: 'Jovian' });
const CAUSE = { front: HOUR_NOW, sides: null };

/** The pads of a Company Ada leads, under the rooms' own host. */
function pads() {
  const saves = new SavesForTests();
  for (const [account, file] of Object.entries(FILES)) saves.files.set(account, JSON.stringify(file));
  let day = 20_000,
    war: War | null = WAR;
  const counted: Result[] = [];
  let ending: ReturnType<CompanyDoor['ended']> = null,
    stepped = 0,
    deaf = 0;
  const door = openMissionDoor({
    open: (...parts) => {
      const door = openCompanyDoor(ROOM_WASM, ...parts);
      return door && { ...door, tick: () => (stepped = door.tick()), ended: () => ending ?? door.ended() };
    },
    ...{ ground, leader: () => 'ada', today: () => day, seed: () => 4242, war: () => war },
    count: (result) => {
      if (deaf-- > 0) return Promise.reject(new Error('the accounts are starting over'));
      counted.push(result);
      return Promise.resolve({ moved: -0.12, bar: 0.38 });
    },
    after: (...asked) => clock.after(...asked),
  });
  const signIn = (account: string) => Promise.resolve({ account, name: account, slot: 0 });
  const { host, clock, restarts } = hosted(signIn, door, saves);
  const pages: CompanyPage[] = [];
  const arrives = async (name: string, change: Partial<Say> = {}) => {
    const page = new CompanyPage(host, ground, name);
    pages.push(page);
    for (let turn = 0; turn < 20 && !page.rally; turn++) {
      await settled();
      clock.advance(STEP_MS);
    }
    page.says({ squad: [soldier(`${name}'s own`)], ...change });
    return page;
  };
  let ticks = 0;
  /** Lets `seconds` pass, in which every page plays and says once a second that it is there. */
  const pass = (seconds: number, input: (page: CompanyPage) => object = () => ({})) => {
    for (let tick = 0; tick < seconds * 60; tick++) {
      if (++ticks % 60 === 0) for (const page of pages) page.says();
      for (const page of pages) page.tick(input(page));
      clock.advance(STEP_MS);
    }
  };
  const gone = (page: CompanyPage) => {
    page.leaves();
    pages.splice(pages.indexOf(page), 1);
  };
  return {
    ...{ arrives, pass, gone, restarts, counted, clock },
    /** Ticks the mission has had. */
    stepped: () => stepped,
    /** The accounts cannot be reached the next `times`. */
    deafens: (times: number) => (deaf = times),
    tomorrow: () => (day += 1),
    wages: (next: War | null) => (war = next),
    ends: (how: typeof ending) => (ending = how),
  };
}

/** Two of a Company on a mission together, both on its ground. */
async function together() {
  const company = pads();
  const ada = await company.arrives('ada', { flight: HOLD }),
    ben = await company.arrives('ben');
  for (const page of [ada, ben]) page.says({ ready: true });
  company.pass(3.2);
  for (const page of [ada, ben]) page.lands();
  return { ...company, ada, ben };
}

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
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: crew });
  await arrives('ben', { ready: true, squad: [soldier('Ben', { gun: null }), soldier('Moss')] });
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
  await arrives('ben', { ready: true, squad: [soldier('Ben', { field, gun }), soldier('Moss', { field })] });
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
  const named = (...ids: string[]) => ids.map((id) => ({ id, rank: 1 }));
  const ada = await arrives('ada', { flight: HOLD, ready: true, brought: named('beam', 'supply', 'barrage', 'boost') });
  const ben = await arrives('ben', { ready: true, brought: named('beam', 'beam', 'nuke', 'boost') });
  pass(3.2);
  for (const page of [ada, ben]) page.lands();
  pass(0.5);
  const brought = (page: CompanyPage) => page.state().brought.map(({ id }) => id);
  assert.deepEqual(brought(ada), ['beam', 'supply', 'barrage', 'boost']);
  assert.deepEqual(brought(ben), ['gatling', 'supply', 'strike', 'boost']);
});

test('a strike one commander calls is seen at work by the others, as another’s', async () => {
  const { arrives, pass } = pads();
  const brought = ['beam', 'supply', 'strike', 'boost'].map((id) => ({ id, rank: 1 }));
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
  await arrives('odd', { ready: true, squad: [soldier('Odd', { gun: null })] });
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
  ada.says({ squad: [soldier('A'.repeat(200))] });
  assert.notEqual(ada.closed, null);
});

test('nobody goes down where there is no front, nor to one that is not theirs, and it is theirs once it is', async () => {
  const { arrives, pass, wages } = pads();
  wages(null);
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(4);
  assert.deepEqual([ada.rally!.refused, ada.rally!.start], ['quiet', null], 'the war is not known yet');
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

test('a mission whose work was done is counted once, and everyone is told what it did', async () => {
  for (const [how, out] of [
    ['out', true],
    ['left', false],
  ] as const) {
    const { ada, ben, pass, ends, counted } = await together();
    pass(1);
    ends(how);
    pass(6);
    await settled();
    pass(0.1);
    const [{ id, ...result } = { id: '' }, ...more] = counted;
    assert.deepEqual([more, id.endsWith('-1')], [[], true]);
    assert.deepEqual(result, { region: HOLD.at, opened: HOUR_NOW, level: 1, out, pledges: ['Jovian'] });
    for (const page of [ada, ben])
      assert.deepEqual(page.rally!.told, { number: 1, at: HOLD.at, moved: -0.12, bar: 0.38 });
  }
  const { ada, pass, ends, counted } = await together();
  pass(1);
  ends('lost');
  pass(6);
  assert.deepEqual([counted, ada.rally!.told], [[], null], 'one that was lost does nothing');
});

test('a mission is flown on the front it was begun for, and its squad has what its planets send', async () => {
  const { ada, pass, wages, ends, counted } = await together();
  const { perks } = JSON.parse(ada.rally!.start!.manifest) as { perks: string[] };
  assert.deepEqual(perks, perksOf(WAR, ['Jovian']));
  wages(warWith());
  pass(1);
  ends('out');
  pass(1);
  assert.equal(counted[0]!.opened, HOUR_NOW, 'the front closed while they were down');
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

test('a mission is counted though the accounts are starting over, and its squad is told where it never is', async () => {
  const { ada, pass, ends, counted, deafens } = await together();
  const waits = async (seconds: number) => {
    for (let second = 0; second < seconds; second++) {
      pass(1);
      await settled();
    }
  };
  deafens(4);
  ends('out');
  await waits(10);
  assert.deepEqual([counted.length, ada.rally!.told], [0, null]);
  await waits(10);
  assert.deepEqual([counted.length, ada.rally!.told?.moved], [1, -0.12]);
  const other = await together();
  other.deafens(Infinity);
  other.ends('out');
  for (let second = 0; second < 70; second++) {
    other.pass(1);
    await settled();
  }
  assert.deepEqual([other.counted.length, other.ada.rally!.told?.moved], [0, null]);
});

/** Ada on a mission by herself, which her page has said is to wait. */
async function waiting() {
  const company = pads();
  const ada = await company.arrives('ada', { flight: HOLD, ready: true });
  company.pass(3.2);
  ada.lands();
  company.pass(1);
  ada.says({ holds: true });
  company.pass(0.1);
  return { ...company, ada };
}

test('a mission waits for the one commander on it while they are gone, and goes on once they are back', async () => {
  const { ada, pass, gone, arrives, stepped, clock } = await waiting();
  const since = stepped();
  gone(ada);
  assert.equal(clock.waiting, 1, 'a timer keeps the room in memory');
  clock.advance(WAITS_MS - 1000);
  const back = await arrives('ada');
  back.takesOver(ada);
  back.follows();
  pass(2);
  assert.equal(stepped(), since, 'their page has yet to say that it goes on');
  back.says({ holds: false });
  pass(1);
  assert.ok(stepped() > since + 50 && started(back) === 1, `${stepped()} after ${since}`);
});

test('a mission that waits for one who is gone keeps nobody else from the pads for good', async () => {
  const { ada, gone, arrives, pass, clock } = await waiting();
  gone(ada);
  const ben = await arrives('ben');
  pass(30);
  assert.equal(started(ben), 1);
  pass(32);
  assert.equal(started(ben), null);
  gone(ben);
  assert.equal(clock.waiting, 0, 'and nothing is kept any more');
});
