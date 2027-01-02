import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRANSFER } from '../gpu/passage.ts';
import { type Planned, type Rally, siteAt, type Told } from '../../../shared/rooms/rally.ts';
import { warWith } from '../../../shared/war/warForTests.ts';
import type { Lead, Watch } from '../../../shared/commanders.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { MissionNews } from '../platform/playerNews.ts';
import type { MenuSaid } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { leaveChart, startsAs } from './campaign.ts';
import type { Departure } from './departure.ts';
import type { Deployment } from './deployment.ts';
import type { Locked, Site } from './missionPlan.ts';
import { fileOf, KIT, runAt, shellAt } from './shellForTests.ts';

// The arms' art makes canvases as it is read; nothing here is painted on one.
const pen: unknown = new Proxy({}, { get: (_pen, name) => (name === 'data' ? [] : () => pen), set: () => true });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => pen;
} as unknown as typeof OffscreenCanvas;
const { Expedition } = await import('./expedition.ts');

/** The galaxy console's chart, as the missions use it. */
const chartOf = () => ({
  landing: undefined as Site | undefined,
  settle(site?: Site) {
    this.landing = site;
  },
  shut: () => undefined,
});

/** A player on a room's mission with `names`, which has come to `outcome`, on their way back from it. */
function back(outcome: 'out' | null, names: readonly string[], state: SquadLink['state'] = 'joined', borrowed = false) {
  const { shell } = shellAt('orbit', {
    ...runAt('orbit'),
    hold: { outcome, exit: { phase: 'closing' }, gates: [] } as never,
  });
  const pending: string[] = [];
  const paid: unknown[] = [];
  const seen = { reads: 0, paid: false, asked: 0, aboard: false, home: 0, told: 0, left: 0, turns: 0, watched: 0 },
    news: string[] = [];
  const squad = {
    ...{ line: null, frame: () => undefined, returns: () => void seen.told++, leave: () => void seen.left++ },
    ...{ state, tick: () => void seen.turns++, watches: () => void seen.watched++ },
    rally: null as Rally | null,
    get paid() {
      return seen.paid;
    },
  };
  const missions = new Expedition({
    platform: { menus: () => undefined, sound: { score: () => undefined }, view: {} } as unknown as Platform,
    ...{ shell, guns: KIT.guns, squad: squad as unknown as SquadLink, load: () => Promise.reject(new Error('unused')) },
    ...{ file: () => null, options: () => ({ assist: false, story: false, steady: false }) },
    ...{ chart: chartOf(), line: () => undefined, landed: () => undefined, war: null },
    ...{ news: (words) => void news.push(words), where: () => 'vessel' },
    company: () => ({ gathered: names.length > 1, leads: true, flies: 'ada' }),
    settled: (receipt) => {
      seen.reads++;
      paid.push(receipt);
    },
    pending: (id) => void pending.push(id),
    ...{ left: () => void seen.home++, rejoin: () => void seen.asked++, aboard: () => seen.aboard },
  });
  const start = { number: 2, seed: 7, planned: high, receipt: 'flight', ...(borrowed && { reserveFrom: 1 }) };
  const company = { seat: borrowed ? 1 : 0, names, owners: names.map((_name, seat) => seat), level: 1 };
  const play = { start, company };
  missions.route.mission = { play, tick: () => undefined } as unknown as Deployment;
  const pass = (seconds: number) => {
    missions.frame(false, seconds, []);
    missions.route.step(seconds);
  };
  missions.tick({});
  missions.tick({});
  // The room ends one that is over by itself, once it has the last of the player's turns.
  assert.deepEqual([seen.told, seen.turns], outcome ? [0, 1] : [1, 0]);
  /** What a pad reads once they are on the deck again and the room says that their mission goes on, but for `more`. */
  const pad = (more: Partial<Rally> = {}) => {
    squad.rally = { player: 1, seat: 0, commanders: [], start, paid: 0, ...more } as unknown as Rally;
    Object.assign(missions.route, { kit: [undefined, { release: () => undefined }] });
    missions.frame(true, 0, []);
    return [missions.pads.plate.action, missions.pads.plate.detail];
  };
  return { seen, news, pass, missions, pad, pending, paid };
}

/** A commander aboard in a Company, or in none, whose room says `rally`. */
function aboard(leads: boolean, gathered = true) {
  const { shell } = shellAt('orbit');
  const seen = { watched: [] as unknown[], left: 0, news: [] as string[], line: null as unknown };
  const changes: MenuSaid[] = [],
    cards: MissionNews[] = [];
  const led: { watch?: Watch } = {};
  const stands = { where: 'vessel' as 'vessel' | 'city' | null, whose: 'harrow' };
  const chart = chartOf();
  const squad = {
    ...{ rally: null as Rally | null, line: 'rejoining', frame: () => undefined, heard: false },
    watches(...told: unknown[]) {
      [seen.watched, this.heard] = [told, true];
    },
    /** Again is nothing more, as with the room's own link. */
    leave() {
      if (this.heard) seen.left++;
      this.heard = false;
    },
  };
  const missions = new Expedition({
    platform: {
      menus: (said: MenuSaid) => changes.push(said),
      sound: { score: () => undefined },
      view: {},
    } as unknown as Platform,
    ...{ shell, guns: KIT.guns, squad: squad as unknown as SquadLink, load: () => Promise.reject(new Error('unused')) },
    ...{ file: () => null, options: () => ({ assist: false, story: false, steady: false }) },
    ...{ chart, line: (line) => void (seen.line = line), landed: () => undefined },
    news: (words, player) => {
      seen.news.push(words);
      if (player) cards.push(player);
    },
    ...{ where: () => stands.where, war: null },
    ...{ company: () => ({ gathered, leads, flies: stands.whose }), watch: () => led.watch },
    ...{ left: () => undefined, rejoin: () => undefined, aboard: () => true },
  });
  /** Locks in a mission, as the planning screen does. */
  const lock = () => {
    const site = { at: high.at, world: 'Kestrel', site: 'High Kite' },
      flight = { at: high.at, kind: 'open', level: 1, drop: null } as const;
    chart.settle(site);
    (missions.briefing as unknown as { kept: Locked }).kept = { site, flight, squad: ['a'] } as unknown as Locked;
  };
  return { missions, squad, seen, stands, chart, lock, shell, led, changes, cards };
}
const high: Planned = {
  ...{ at: 'kestrel/high-kite', kind: 'open', level: 4, drop: null, day: 1, won: 0, cause: null },
};

test('the pads are closed until whoever leads has locked a mission in, and say what they wait for', () => {
  const lead = aboard(true, false);
  lead.missions.frame(true, 0, []);
  assert.equal(lead.missions.called, false, 'and the compass points to the galaxy map');
  assert.equal(lead.missions.pads.plate.detail, 'NO MISSION');
  lead.lock();
  assert.deepEqual([lead.missions.called, lead.missions.pads.plate.label], [true, 'TRANSMAT PAD']);
  lead.chart.landing = undefined;
  assert.equal(lead.missions.called, false, 'a landing site that is lost closes them again');

  const { missions, squad, changes, cards } = aboard(false),
    commanders = [
      { name: 'Harrow', player: 1, leads: true, at: 'console' },
      { name: 'Quill', player: 2, leads: false, at: 'vessel' },
    ];
  missions.frame(true, 0, []);
  assert.equal(missions.pads.plate.detail, 'NO MISSION');
  const says = (more: object) => {
    squad.rally = { player: 2, seat: null, commanders, planned: high, wait: null, start: null, ...more } as never;
    missions.frame(true, 0, []);
    return [missions.called, missions.pads.plate.label, missions.pads.plate.detail];
  };
  assert.deepEqual(says({ locked: false }), [false, 'PADS CLOSED', 'LEADER CHOOSING']);
  assert.deepEqual(says({ locked: true }), [true, 'TRANSMAT PAD', 'PREPARING']);
  says({ locked: true, wait: 30 });
  says({ locked: true, wait: 29 });
  says({ locked: false, planned: null });
  assert.deepEqual(
    cards.map((card) => card.phase),
    ['planning', 'locked', 'ready'],
  );
  assert.deepEqual(
    changes.filter((item) => item.kind === 'amendNews'),
    [
      { kind: 'amendNews', slot: 'mission', player: { ...cards[2], seconds: 29 } },
      { kind: 'amendNews', slot: 'mission', player: null },
    ],
  );
});

test('a mission locked in outlives a campaign made anew for the same commander, and none made for another', () => {
  const { missions, chart, lock } = aboard(true, false);
  const pads = (next: 'go' | null) => {
    // As the game does where the campaign's room was lost, or another commander is played.
    missions.stop();
    leaveChart({ ...chart, stop: () => undefined }, missions.briefing, { next });
    missions.frame(true, 0, []);
    return [missions.called, missions.pads.plate.label];
  };
  lock();
  assert.deepEqual(pads(null), [true, 'TRANSMAT PAD']);
  assert.deepEqual(pads('go'), [false, 'PADS CLOSED']);
});

test('a room lost and joined again under the scan on the way down leaves the trip as it was', () => {
  const { missions } = aboard(true, false);
  const stays = () => {
    const joined = { started: true, next: 'go', begun: true, bound: false, switching: false, owed: false } as const;
    return startsAs({ ...joined, inMission: missions.away, was: 'orbit' }).stays;
  };
  assert.deepEqual([stays(), missions.idle], [false, true], 'on the deck the campaign is shown from its start');
  let landed = 0;
  missions.route.arrive(
    'Transmitting.',
    () => void landed++,
    undefined,
    () => undefined,
  );
  assert.deepEqual([stays(), missions.idle], [true, false]);
  missions.route.step(TRANSFER.cover);
  assert.equal(landed, 1);
});

test('a Company is heard from aboard and from the city, and whoever leads says what they locked in', () => {
  const lead = aboard(true),
    none = { flight: null, locked: false, squad: [], mark: null };
  lead.missions.frame(true, 0, []);
  assert.deepEqual(lead.seen.watched, ['vessel', none], 'one only looked at on the chart is not said');
  lead.lock();
  lead.missions.frame(true, 0, []);
  const flight = { at: high.at, kind: 'open', level: 1, drop: null };
  assert.deepEqual(lead.seen.watched, ['vessel', { flight, locked: true, squad: ['a'], mark: null }]);
  assert.equal(lead.seen.line, null, 'a room out of reach is nothing to one who walks the deck');
  const { missions, seen, stands, squad } = aboard(false);
  missions.frame(true, 0, []);
  assert.deepEqual([seen.watched, missions.called], [['vessel', none], false]);
  const commanders = [
    { name: 'Harrow', player: 1, leads: true, at: 'vessel' },
    { name: 'Quill', player: 2, leads: false, at: 'vessel' },
  ];
  const says = { player: 2, seat: null, commanders, planned: high, locked: true, wait: null, start: null };
  squad.rally = says as unknown as Rally;
  missions.frame(true, 0, []);
  missions.frame(true, 0, []);
  assert.deepEqual(seen.news, ['Harrow chose High Kite, Kestrel, on Grim. Go to a transmat pad to join.']);
  [stands.where, stands.whose] = ['city', 'quill'];
  missions.frame(true, 0, []);
  assert.deepEqual([seen.watched, seen.left], [['city', none], 1], 'another Company has a room of its own');
  stands.where = null;
  missions.frame(true, 0, []);
  assert.equal(seen.left, 2);
});

test('an AI whose party the player joined takes the vessel there, plans the mission and opens the pads', () => {
  const { missions, squad, seen, led, shell, lock, cards } = aboard(true, false);
  const profile = shell.run!.profile as { planet: string };
  profile.planet = 'Raum';
  const none = { flight: null, locked: false, squad: [], mark: null },
    flight = { at: high.at, kind: 'open', level: 1, drop: null };
  /** What the accounts tell next: `by` leads, among those of the party. */
  const plans = (more: Partial<Lead> | null, ...party: string[]) => {
    const lead = more && { by: 'p7', at: high.at, kind: 'open', level: 1, made: 5, ready: false, ...more };
    led.watch = { party: party.map((id) => ({ id, name: id === 'p7' ? 'Pike' : 'Rook' })), lead } as unknown as Watch;
  };
  const passes = () => {
    missions.frame(true, 0, []);
    return [...(shell.take().acts ?? [])];
  };
  lock();
  passes();
  assert.equal(missions.called, true, 'the player had a mission of their own');
  seen.news.length = 0;
  plans({}, 'p7');
  shell.route = 'paused';
  assert.deepEqual(passes(), [], 'nothing moves behind an open menu');
  shell.route = '';
  assert.deepEqual(passes(), [{ warp: 'Kestrel' }]);
  assert.deepEqual(seen.news, ['Pike set a course for Kestrel.']);
  assert.equal(cards[0]?.phase === 'course' && cards[0].pilot, 'p7');
  assert.deepEqual(passes(), [], 'once');
  assert.deepEqual([seen.watched, missions.called], [['vessel', none], false], 'nobody lands from another planet');
  profile.planet = 'Kestrel';
  passes();
  assert.deepEqual(seen.watched, ['vessel', { flight, locked: false, squad: [], mark: null }]);
  const commanders = [{ name: 'Quill', player: 1, leads: true, at: 'vessel' }];
  const hears = (locked: boolean) => {
    squad.rally = { player: 1, seat: null, commanders, planned: { ...high, level: 1 }, locked, wait: null } as never;
    passes();
    return [missions.pads.plate.label, missions.pads.plate.detail];
  };
  assert.deepEqual(hears(false), ['PADS CLOSED', 'LEADER CHOOSING']);
  plans({ ready: true }, 'p7');
  assert.deepEqual(hears(true), ['TRANSMAT PAD', 'PREPARING']);
  assert.deepEqual(seen.watched, ['vessel', { flight, locked: true, squad: [], mark: null }]);
  assert.deepEqual(seen.news.slice(1), [
    'Pike is planning a mission at High Kite, Kestrel.',
    'Pike chose High Kite, Kestrel, on Normal. Go to a transmat pad to join.',
  ]);

  lock();
  passes();
  const own = missions.briefing.tells(null);
  assert.deepEqual(own, { flight, locked: true, squad: ['a'], mark: null }, 'the player may choose still');
  plans({ made: 6, at: 'raum/iron-steps' }, 'p7');
  assert.deepEqual(passes(), [], 'and then goes nowhere else for them');
  missions.briefing.unlock();
  assert.deepEqual(passes(), [{ warp: 'Raum' }]);
  plans(null);
  squad.rally = null;
  passes();
  assert.deepEqual(missions.briefing.tells(null), none);
  assert.equal(missions.called, false, 'dismissed, they plan no more');
});

test('a course announced before the room responds is withdrawn on dismissal or campaign change', () => {
  for (const stop of [false, true]) {
    const { missions, shell, led, changes, cards } = aboard(true, false);
    (shell.run!.profile as { planet: string }).planet = 'Raum';
    led.watch = {
      party: [{ id: 'p7', name: 'Pike' }],
      lead: { by: 'p7', at: high.at, kind: 'open', level: 1, made: 5, ready: false },
    } as unknown as Watch;
    missions.frame(true, 0, []);
    assert.equal(cards[0]?.phase, 'course');
    if (stop) missions.stop();
    else {
      delete led.watch;
      missions.frame(true, 0, []);
    }
    missions.stop();
    assert.deepEqual(
      changes.filter((item) => item.kind === 'amendNews'),
      [{ kind: 'amendNews', slot: 'mission', player: null }],
    );
  }
});

test('a player who hides the page while ready tells the room at once, as a hidden page has no more frames', () => {
  const { missions, squad, seen } = aboard(false);
  const says: unknown[] = [];
  Object.assign(squad, {
    musters: (where: string, { ready }: { ready: boolean }) => void says.push([where, ready]),
    frame: () => void says.push(seen.watched[0]),
  });
  squad.rally = { player: 2, seat: null, commanders: [], planned: high, locked: true, start: null } as never;
  assert.equal(missions.idle, true);
  (missions as unknown as { departure: Departure }).departure.begin();
  assert.deepEqual(says, [['pads', true]]);
  assert.equal(missions.idle, false, 'late pay must not reload the deck under a player who is ready');
  missions.shown(true);
  assert.deepEqual(says, [['pads', true], 'vessel'], 'no longer at the pads');
  missions.shown(true);
  assert.equal(says.length, 2, 'and only once');
});

test('one alone whose page was loaded anew is called back to the mission they were on, and asks once', () => {
  const { missions, seen, squad } = aboard(false, false);
  missions.frame(true, 0, []);
  assert.deepEqual([seen.watched[0], missions.called], ['vessel', false]);
  const commanders = [{ name: 'Harrow', player: 1, leads: true, at: 'vessel' }];
  const start = { number: 2, seed: 7, planned: high };
  squad.rally = { player: 1, seat: 0, commanders, planned: null, wait: null, start } as unknown as Rally;
  missions.frame(true, 0, []);
  missions.frame(true, 0, []);
  assert.deepEqual(seen.news, ['Your squad is still at High Kite. Go to a transmat pad to join.']);
  assert.deepEqual([missions.called, seen.left], [true, 0]);
  squad.rally = { ...squad.rally, start: null };
  missions.frame(true, 0, []);
  assert.deepEqual([missions.called, seen.left], [false, 1], 'it ended without them');
  seen.watched = [];
  missions.frame(true, 0, []);
  assert.deepEqual([seen.watched, seen.left], [[], 1], 'their own room is not kept awake for the deck');
});

test('the way back from a mission is held until what it paid is in the player’s file', () => {
  const { seen, pass, missions, paid } = back('out', ['Harrow', 'Quill']);
  assert.equal(missions.idle, false);
  pass(TRANSFER.cover + 1);
  assert.deepEqual([seen.home, seen.asked, seen.reads], [0, 0, 0]);
  seen.paid = true;
  pass(0.1);
  pass(0.1);
  assert.deepEqual([seen.home, seen.asked, seen.reads], [0, 1, 1], 'the profile and settled crew are each read once');
  assert.deepEqual(paid, ['flight'], 'a late check on the same mission has nothing left to wait for');
  missions.renewed();
  pass(0.1);
  assert.equal(seen.home, 0, 'the deck is not there until the campaign plays on from the title');
  seen.aboard = true;
  pass(0.1);
  assert.deepEqual([seen.home, seen.left, missions.mission, missions.briefing.won], [1, 1, undefined, 1]);
  assert.equal(missions.idle, true);
});

test('the pads lead back to a mission its player left while it goes on, and never to one that has ended', () => {
  const left = back(null, ['Harrow', 'Quill']);
  left.pass(TRANSFER.cover);
  assert.deepEqual(left.pad(), ['REJOIN', 'HIGH KITE, KESTREL']);
  assert.deepEqual(left.pad({ paid: 2 }), ['', 'NO MISSION'], 'one the room has paid them for is over');
  assert.deepEqual(left.pad({ start: null }), ['', 'NO MISSION']);
  assert.deepEqual(left.news, ['Your squad is still at High Kite. Go to a transmat pad to join.']);
  const ended = back('out', ['Harrow', 'Quill']);
  ended.pass(TRANSFER.cover + 6);
  assert.equal(ended.seen.home, 1);
  assert.deepEqual([ended.pad(), ended.news], [['', 'NO MISSION'], []]);
});

test('one alone whom the room has not paid asks it for the mission, as it may never have heard them go', () => {
  for (const [state, paid, watched] of [
    ['rejoining', false, 1],
    // The link came back during the way, too late to say that they left.
    ['joined', false, 1],
    ['joined', true, 0],
    ['over', false, 0],
  ] as const) {
    const { seen, pass, missions } = back(null, ['Harrow'], state);
    seen.paid = paid;
    pass(TRANSFER.cover + 6.1);
    missions.frame(true, 0, []);
    assert.deepEqual([seen.home, seen.watched], [1, watched], `${state}, paid ${paid}`);
  }
});

test('what was kept to draw a mission is let go as the player leaves it, and no sooner', () => {
  const { seen, pass, missions } = back(null, ['Harrow', 'Quill']);
  let released = 0;
  // The route's own, which only a load makes.
  Object.assign(missions.route, { kit: [undefined, { release: () => void released++ }, undefined] });
  pass(TRANSFER.cover / 2);
  assert.deepEqual([seen.home, released], [0, 0]);
  pass(TRANSFER.cover);
  assert.deepEqual([seen.home, released], [1, 1]);
});

test('one alone who leaves theirs is held for what they found, and one who leaves a Company down there is not', () => {
  const alone = back(null, ['Harrow']);
  alone.pass(TRANSFER.cover + 1);
  assert.equal(alone.seen.home, 0);
  const together = back(null, ['Harrow', 'Quill']);
  together.pass(TRANSFER.cover);
  assert.equal(together.seen.home, 1);
});

test('nobody is held for good: a room that is gone, or slow to say, lets them go', () => {
  const slow = back('out', ['Harrow']);
  slow.pass(5);
  assert.equal(slow.seen.home, 0);
  slow.pass(2);
  assert.equal(slow.seen.home, 1);
  const gone = back(null, ['Harrow'], 'over');
  gone.pass(TRANSFER.cover);
  assert.equal(gone.seen.home, 1);
});

const planned = { at: 'briar/walled-garden', kind: 'conquest', level: 1, drop: null, day: 20_000, won: 0 } as const;
const sides = { ours: 'Saturnian', theirs: 'Jovian', attacks: false, garrison: 'ours' } as const;
const came = { number: 3, at: planned.at, moved: -0.06, bar: 0.38, settled: undefined };

test('the war is asked after at the galaxy map too, where nobody stands ready on a pad', () => {
  const asked: boolean[] = [];
  const parts = {
    ...{ platform: { menus: () => undefined }, shell: shellAt('orbit').shell, guns: KIT.guns, squad: null },
    ...{ load: () => Promise.reject(new Error('not asked for')), file: () => null, options: () => ({}) },
    ...{ chart: chartOf(), company: () => null, line: () => undefined, landed: () => undefined },
    ...{ left: () => undefined, war: { frame: (onDeck: boolean) => void asked.push(onDeck) } },
  };
  const trip = new Expedition(parts as unknown as ConstructorParameters<typeof Expedition>[0]);
  const stood: boolean[] = [];
  Object.assign(trip.pads, { stands: () => true });
  Object.assign(trip, { departure: { frame: (_seconds: number, stands: boolean) => void stood.push(stands) } });
  trip.frame(true, 0, []);
  trip.frame(true, 0, [], true);
  trip.frame(false, 0, []);
  assert.deepEqual(
    [asked, stood],
    [
      [true, true, false],
      [true, false, false],
    ],
  );
});

test('what a mission did to its front is told once, however often the room says it, and the war is asked after', () => {
  const said: MenuSaid[] = [];
  const squad = { rally: null as Rally | null, line: null, frame: () => undefined, leave: () => undefined };
  let stale = 0;
  const parts = {
    ...{ platform: { menus: (one: MenuSaid) => void said.push(one) }, shell: shellAt('orbit').shell, guns: KIT.guns },
    ...{ load: () => Promise.reject(new Error('not asked for')), file: () => null, options: () => ({}), squad },
    ...{ chart: chartOf(), company: () => null, line: () => undefined, landed: () => undefined },
    ...{ left: () => undefined, war: { frame: () => undefined, stale: () => void stale++ } },
  };
  const trip = new Expedition(parts as unknown as ConstructorParameters<typeof Expedition>[0]);
  const flight = (number: number) => ({ number, seed: 21, planned: { ...planned, cause: { front: 1, sides } } });
  const heard = (told: Told | null, number: number | null = 3) => {
    // Every message of the room's is read anew, so nothing in it is the same object as before.
    const start = number && flight(number);
    squad.rally = structuredClone({ told, start }) as unknown as Rally;
    trip.frame(true, 0, []);
    return said.splice(0).map((one) => (one.kind === 'news' ? one.text : one.kind));
  };
  const flown = (number: number) => ({ play: { start: flight(number) } }) as unknown as Deployment;
  trip.route.mission = flown(3);
  assert.deepEqual(heard(null), []);
  assert.deepEqual(
    heard({ ...came, at: 'calyx/battle-reef' }),
    [],
    'the same number at another site is not this mission',
  );
  assert.deepEqual(heard(came), ['Front moved 6% your way. You hold 62%.']);
  for (let again = 0; again < 3; again++) assert.deepEqual(heard(came), []);
  assert.equal(stale, 1);
  assert.deepEqual(
    heard({ ...came, number: 4 }, 4),
    [],
    'the next flight started while they were still reading the result',
  );
  trip.route.mission = undefined;
  assert.deepEqual(heard({ ...came, number: 4 }, 4), [], 'the rest of the Company flew that one without them');
  trip.route.mission = flown(5);
  heard(null, 5);
  trip.route.mission = undefined;
  assert.equal(heard({ ...came, number: 5, bar: 0.32 }, null).length, 1, 'told on the deck as well');
  assert.equal(stale, 2);
});

test('a passenger hears only their own pending order, once per live mission', () => {
  const said: MenuSaid[] = [];
  const squad = { rally: null as Rally | null, line: null, frame: () => undefined, leave: () => undefined };
  const report = warWith();
  const { choices, opened } = report.councils!.Dorset;
  const region = choices[0]!.region;
  const ballot = { opened, region, faction: 'Dorset', counted: false };
  const war = { war: { ...report, ballot }, hour: opened + 1, frame: () => undefined };
  const trip = new Expedition({
    ...{ platform: { menus: (one: MenuSaid) => void said.push(one) }, shell: shellAt('orbit').shell, guns: KIT.guns },
    ...{ load: () => Promise.reject(new Error('not asked for')), file: () => null, options: () => ({}), squad },
    ...{ chart: chartOf(), company: () => null, line: () => undefined, landed: () => undefined },
    ...{ left: () => undefined, war },
  } as unknown as ConstructorParameters<typeof Expedition>[0]);
  const hear = (seed: number, pledge: string, online = true) => {
    const cause = online ? { front: opened, sides: null } : null;
    const start = { number: seed, seed, planned: { ...planned, cause } };
    trip.route.mission = { play: { start }, tick: () => undefined } as unknown as Deployment;
    squad.rally = {
      start,
      player: 2,
      seat: 1,
      commanders: [
        { player: 1, pledge: 'Dorset' },
        { player: 2, pledge },
      ],
    } as unknown as Rally;
    trip.frame(false, 0, []);
    return said.splice(0);
  };
  assert.deepEqual(hear(1, 'Jovian'), [], 'the leader has a different pledge');
  assert.deepEqual(hear(2, 'Dorset', false), []);
  assert.deepEqual(hear(3, 'Dorset'), [
    {
      kind: 'news',
      text: `War Council / ${siteAt(region).site}. Finish the main objective and extract to count your vote.`,
    },
  ]);
  assert.deepEqual(hear(3, 'Dorset'), []);
  ballot.counted = true;
  assert.deepEqual(hear(4, 'Dorset'), []);
  ballot.counted = false;
  war.hour = report.councils!.Dorset.ends;
  assert.deepEqual(hear(5, 'Dorset'), []);
});

test('the pad sends only live Expedition discoveries to the commander who left the vessel', () => {
  for (const online of [false, true]) {
    const { shell, said } = shellAt('orbit', {}, online);
    const parts = {
      platform: { menus: (line: MenuSaid) => shell.out.menus(line), sound: { score: () => undefined } },
      shell,
      guns: KIT.guns,
      load: () => Promise.reject(new Error('unused')),
      squad: null,
      war: null,
      file: () => fileOf({ alias: 'Quill' }),
      options: () => ({}),
      chart: chartOf(),
      landed: () => undefined,
      company: () => null,
    };
    const trip = new Expedition(parts as unknown as ConstructorParameters<typeof Expedition>[0]);
    const pad = (trip as unknown as { departure: { parts: ConstructorParameters<typeof Departure>[0] } }).departure
      .parts;
    shell.out.commanders.play(2);
    let behind = false,
      expedition = true;
    const page = { id: 'trace/cave' };
    const mission = {
      play: {},
      land: () => ({ odds: 1 }),
      transcript: { drain: () => page },
      tick: () => ({ run: { expedition: expedition ? {} : undefined }, behind }),
    } as unknown as Deployment;
    trip.route.mission = mission;
    trip.tick({});
    pad.down({ at: high.at, world: 'Kestrel', site: 'High Kite' }, () => mission);
    trip.route.step(TRANSFER.cover + 1);
    shell.out.commanders.play(1);
    behind = true;
    trip.tick({});
    behind = false;
    expedition = false;
    trip.tick({});
    expedition = true;
    trip.tick({});
    assert.deepEqual(
      said.filter((one) => one.kind === 'evidence'),
      [{ kind: 'evidence', alias: 'Quill', slot: 2, online, page }],
    );
  }
});

test('a completed flight still awaiting pay after six seconds leaves a receipt for recovery', () => {
  for (const names of [['Harrow'], ['Harrow', 'Quill']]) {
    const late = back('out', names, 'rejoining');
    late.pass(6.1);
    assert.equal(late.seen.home, 1);
    assert.deepEqual(late.pending, ['flight']);
    const paid = back('out', names);
    paid.seen.paid = true;
    paid.pass(6.1);
    assert.deepEqual(paid.pending, []);
    assert.equal(paid.seen.asked, 1);
  }
});

test('the pad discloses borrowed kit and a relief seat leaves without payroll or career credit', () => {
  const loan = back('out', ['Harrow', 'Quill'], 'joined', true);
  loan.seen.paid = true;
  loan.pass(TRANSFER.cover + 0.1);
  assert.deepEqual([loan.seen.home, loan.seen.asked, loan.seen.reads, loan.missions.briefing.won], [1, 0, 0, 0]);
  assert.deepEqual(loan.pending, []);
  assert.deepEqual(loan.pad({ seat: null, canRelieve: true }), ['JOIN', 'BORROWED KIT · NO PAY']);
  assert.ok(loan.news.some((line) => line.includes('Take a place at')));
  const left = back(null, ['Harrow', 'Quill'], 'joined', true);
  left.pass(TRANSFER.cover);
  assert.deepEqual(left.pad({ seat: 1 }), ['REJOIN', 'BORROWED KIT · NO PAY']);
});
