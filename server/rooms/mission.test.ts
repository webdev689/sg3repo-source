import { makeGround } from '#ground';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf, now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import type { PersonalMarket } from '../../shared/crew/recruitRoster.ts';
import type { Supplies } from '../../shared/crew/supplies.ts';
import { CompanyPage } from '../../shared/rooms/companyForTests.ts';
import { openCompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { STEP_MS, SavesForTests, hosted, settled } from '../../shared/rooms/hostForTests.ts';
import { type Flight, type MakeGround, type Say, markOf, padsOf } from '../../shared/rooms/rally.ts';
import { PLACEHOLDER_AWAY_MS } from '../../shared/rooms/roomHost.ts';
import { ROOM_WASM } from '../../shared/rooms/roomWasmForTests.ts';
import { perksOf } from '../../shared/war/perks.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';
import type { Result as Fought, War } from '../../shared/war/war.ts';
import { openMissionDoor } from './mission.ts';
import type { Paid, Result } from './missionPay.ts';
import type { Arrived } from './missionWords.ts';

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

const FILES = {
  ada: { version: 3, alias: 'Harrow', save: 'pad', starter: 'Jovian', pledge: 'Jovian', planet: 'Raum', tags: 6 },
  ben: { version: 3, alias: 'Quill', save: 'pad', starter: 'Dorset' },
  odd: { alias: 'x', starter: 'Jovian', pledge: 5, armory: 'none', haul: [], look: 7, intro: 'no' },
};

/** The Lattice comes for where every mission here is, which anyone may meet. */
const WAR = warWith({ region: HOLD.at, attacker: 'Lattice', defender: 'Jovian' });
const CAUSE = { front: HOUR_NOW, sides: null };

/** The pads of a Company Ada leads, under the rooms' own host, or of Ada alone: a mission comes out as `over` says once
 *  that is set, with its work done or not. */
function pads(crews: Partial<Record<keyof typeof FILES, ReturnType<typeof crewOf>>> = {}, files: object = {}) {
  const saves = new SavesForTests();
  /** The accounts have every crew as it is now. */
  const kept = () => {
    for (const [account, file] of Object.entries({ ...FILES, ...files })) {
      const [crew = null] = crews[account as keyof typeof FILES]?.kept.values() ?? [];
      saves.files.set(account, JSON.stringify({ slot: 0, file: JSON.stringify(file), crew } satisfies Arrived));
    }
  };
  kept();
  let day = 20_000,
    war: War | null = WAR;
  const over: { how: boolean | null; done: boolean } = { how: null, done: false };
  const paid: (Paid & { readonly account: string })[] = [],
    counted: Fought[] = [];
  /** Whether they answer, and how many more times they do not where a mission is to be counted for the war. */
  const accounts = { down: false, deaf: 0 };
  const door = openMissionDoor({
    open: (...made) => {
      const real = openCompanyDoor(ROOM_WASM, ...made);
      const result = () => {
        const all = JSON.parse(real!.result()) as Result;
        return JSON.stringify(over.done ? { ...all, primary: true, won: over.how } : all);
      };
      return real && { ...real, ended: () => over.how, result };
    },
    ...{ ground, leader: () => 'ada', today: () => day, seed: () => 4242, now: () => now, war: () => war },
    pay: ({ account }, owed) => Promise.resolve(paid.push({ account, ...owed }) > 0),
    count: (fought) => {
      if (accounts.deaf-- > 0) return Promise.reject(new Error('the accounts are starting over'));
      counted.push(fought);
      return Promise.resolve({ moved: -0.12, bar: 0.38 });
    },
    load: (whose) => (accounts.down ? Promise.reject(new Error('no answer')) : saves.load(whose)),
    after: (millis, fire) => clock.after(millis, fire),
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
    // Nothing a page says of its soldier is heeded where the accounts keep no crew: it is the file's own.
    page.says({ squad: ['s1-1'], ...change });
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
  /** What `account`'s missions ever paid, as their file has it when they next come. */
  const pays = (account: keyof typeof FILES, credits: number) =>
    saves.files.set(
      account,
      JSON.stringify({ slot: 0, crew: null, file: JSON.stringify({ ...FILES[account], haul: { bank: { credits } } }) }),
    );
  return {
    ...{ arrives, pass, gone, restarts, over, paid, pays, counted, kept, accounts, door },
    tomorrow: () => (day += 1),
    wages: (next: War | null) => (war = next),
  };
}

/** Two of a Company on a mission together, both on its ground, by their own files or `files`. */
async function together(files: object = {}) {
  const company = pads({}, files);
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
    [await chosen(0, 4), await chosen(1260, 4), await chosen(3610, 4), await chosen(6960, 4), await chosen(6960, 0)],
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
  assert.deepEqual([ben.rally!.planned?.level, ben.rally!.led], [1, false]);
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

/** The ids of a crew, in the order they came aboard. */
const idsOf = ({ crew }: ReturnType<typeof crewOf>) => crew().soldiers.map(({ id }) => id);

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

/** A commander's file whose vessel brings these. */
const bringing = (file: object, ...brought: string[]) => ({
  ...file,
  intro: { ordnance: Object.fromEntries(brought.map((id) => [id, 1])), brought },
});

test('each commander goes down with the four pieces their file brings, and a vessel’s own where it names others', async () => {
  const files = {
    ada: bringing(FILES.ada, 'beam', 'supply', 'barrage', 'boost'),
    ben: bringing(FILES.ben, 'beam', 'beam', 'nuke', 'boost'),
  };
  const { ada, ben, pass } = await together(files);
  pass(0.5);
  const brought = (page: CompanyPage) => page.state().brought.map(({ id }) => id);
  assert.deepEqual(brought(ada), ['beam', 'supply', 'barrage', 'boost']);
  assert.deepEqual(brought(ben), ['gatling', 'supply', 'artillery', 'boost']);
});

test('a strike one commander calls is seen at work by the others, as another’s', async () => {
  const { ada, ben, pass } = await together({ ada: bringing(FILES.ada, 'beam', 'supply', 'artillery', 'boost') });
  pass(4);
  let calls = 0;
  pass(3, (page) => (page === ada && calls++ < 2 ? { acts: calls === 1 ? [{ call: 'beam' }] : ['ordnance'] } : {}));
  const seen = (page: CompanyPage) => page.state().works?.map(({ slot, anothers }) => [slot, !!anothers]);
  assert.deepEqual([seen(ada), seen(ben)], [[[7, false]], [[7, true]]]);
});

test('a rack holds what its caller’s rank gives, and one who was away as it was used finds the same on it', async () => {
  const file = bringing(FILES.ada, 'pantherSupply', 'supply', 'artillery', 'boost');
  file.intro.ordnance['pantherSupply'] = 3;
  const { ada, ben, pass, gone, arrives } = await together({ ada: file });
  gone(ben);
  const acts: Record<number, object> = { 60: ['frag'], 240: [{ call: 'pantherSupply' }], 241: ['ordnance'] };
  let tick = 0;
  pass(12, () => ({ acts: acts[tick++] ?? [] }));
  const left = (page: CompanyPage) => page.state().vehicles?.[0]?.roam?.supplies;
  assert.deepEqual(left(ada), [12, 12]);
  pass(5, () => {
    const { p, tail, vehicles: [rack] = [] } = ada.state();
    return { look: [Math.atan2(rack!.x - p.x, p.z - rack!.z), 0], z: 1, acts: tail ? ['use'] : [] };
  });
  const back = await arrives('ben');
  pass(0.1);
  back.lands();
  pass(1);
  for (const page of [ada, back]) assert.deepEqual(left(page), [11, 12]);
});

test('a mission is made from whatever is in a commander’s file', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  await arrives('odd', { ready: true });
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
  pass(1);
  assert.equal(started(back), null);
});

test('a mission waits a minute for one who is back aboard with their page loaded anew', async () => {
  const { arrives, pass, gone, paid } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  ada.lands();
  pass(2);
  gone(ada);
  pass(20);
  const back = await arrives('ada', { at: 'vessel' });
  pass(50);
  assert.deepEqual([back.rally!.seat, started(back), paid.length], [0, 1, 0], 'theirs to rejoin from the vessel');
  back.says(bound(1));
  pass(30);
  back.says({ down: null });
  pass(1);
  assert.deepEqual([started(back), paid.length], [null, 1], 'left by choice, it is over');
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

test('a mission whose work was done is counted once, and everyone is told what it did', async () => {
  for (const out of [true, false]) {
    const { ada, ben, pass, over, counted, paid } = await together();
    pass(1);
    Object.assign(over, { how: out, done: true });
    pass(6);
    await settled();
    pass(0.1);
    const [{ id, ...result } = { id: '' }, ...more] = counted;
    assert.deepEqual([more, new Set([id, ...paid.map(({ sortie }) => sortie.id)]).size, paid.length], [[], 1, 2]);
    assert.deepEqual(result, { region: HOLD.at, opened: HOUR_NOW, level: 1, out, pledges: ['Jovian'] });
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

test('a commander alone has all four pads, and may stop their mission for as long as they like', async () => {
  const hers = crewOf(4, 'Harrow');
  const { arrives, pass, paid } = pads({ ada: hers });
  const ada = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(hers) });
  pass(3.2);
  assert.deepEqual(
    ada.rally!.start!.soldiers.map(({ seat }) => seat),
    [0, 0, 0, 0],
  );
  ada.lands();
  pass(2);
  const stands = ada.state().t;
  // Its menu is open: it takes no tick, and says only that it is there.
  const { flown } = ada;
  ada.flown = undefined;
  pass(30);
  ada.flown = flown;
  pass(0.5);
  const since = ada.state().t - stands;
  assert.ok(since > 0.3 && since < 1, `${since} seconds on`);
  assert.equal(paid.length, 0);
});
