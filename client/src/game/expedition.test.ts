import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRANSFER } from '../gpu/passage.ts';
import type { Planned, Rally } from '../../../shared/rooms/rally.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { Platform } from '../platform/platform.ts';
import type { Deployment } from './deployment.ts';
import { KIT, runAt, shellAt } from './shellForTests.ts';

// The arms' art makes canvases as it is read; nothing here is painted on one.
const pen: unknown = new Proxy({}, { get: (_pen, name) => (name === 'data' ? [] : () => pen), set: () => true });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => pen;
} as unknown as typeof OffscreenCanvas;
const { Expedition } = await import('./expedition.ts');

/** A player on a room's mission with `names`, which has come to `outcome`, on their way back from it. */
function back(outcome: 'out' | null, names: readonly string[], lost = false) {
  const { shell } = shellAt('orbit', {
    ...runAt('orbit'),
    hold: { outcome, exit: { phase: 'closing' }, gates: [] } as never,
  });
  const seen = { paid: false, asked: 0, aboard: false, home: 0, told: 0, left: 0, turns: 0 };
  const squad = {
    ...{ line: null, frame: () => undefined, returns: () => void seen.told++, leave: () => void seen.left++ },
    ...{ state: lost ? 'over' : 'joined', tick: () => void seen.turns++ },
    get paid() {
      return seen.paid;
    },
  };
  const missions = new Expedition({
    platform: { menus: () => undefined, sound: { score: () => undefined }, view: {} } as unknown as Platform,
    ...{ shell, guns: KIT.guns, squad: squad as unknown as SquadLink, load: () => Promise.reject(new Error('unused')) },
    ...{ file: () => null, options: () => ({ assist: false, story: false, steady: false }) },
    ...{ landing: () => undefined, line: () => undefined, landed: () => undefined },
    ...{ spent: () => undefined, news: () => undefined, where: () => 'vessel' },
    company: () => ({ gathered: names.length > 1, leads: true, flies: 'ada' }),
    ...{ left: () => void seen.home++, rejoin: () => void seen.asked++, aboard: () => seen.aboard },
  });
  const play = { company: { seat: 0, names, owners: names.map((_name, seat) => seat), level: 1 } };
  missions.route.mission = { play, tick: () => undefined } as unknown as Deployment;
  const pass = (seconds: number) => {
    missions.frame();
    missions.route.step(seconds);
  };
  missions.tick({});
  missions.tick({});
  // The room ends one that is over by itself, once it has the last of the player's turns.
  assert.deepEqual([seen.told, seen.turns], outcome ? [0, 1] : [1, 0]);
  return { seen, pass, missions };
}

/** A commander aboard in a Company, whose room says `rally`. */
function aboard(leads: boolean) {
  const { shell } = shellAt('orbit');
  const seen = { watched: [] as unknown[], left: 0, news: [] as string[], line: null as unknown };
  const stands = { where: 'vessel' as 'vessel' | 'city' | null, whose: 'harrow' };
  const site = { at: 'kestrel/high-kite', world: 'Kestrel', site: 'High Kite' };
  const squad = {
    ...{ rally: null as Rally | null, line: 'rejoining', frame: () => undefined, leave: () => void seen.left++ },
    watches: (...told: unknown[]) => void (seen.watched = told),
  };
  const missions = new Expedition({
    platform: { menus: () => undefined, sound: { score: () => undefined }, view: {} } as unknown as Platform,
    ...{ shell, guns: KIT.guns, squad: squad as unknown as SquadLink, load: () => Promise.reject(new Error('unused')) },
    ...{ file: () => null, options: () => ({ assist: false, story: false, steady: false }) },
    ...{ landing: () => site, line: (line) => void (seen.line = line), landed: () => undefined },
    ...{ spent: () => undefined, news: (words) => void seen.news.push(words) },
    where: () => stands.where,
    company: () => ({ gathered: true, leads, flies: stands.whose }),
    ...{ left: () => undefined, rejoin: () => undefined, aboard: () => true },
  });
  return { missions, squad, seen, stands };
}
const planned: Planned = { at: 'kestrel/high-kite', kind: 'open', level: 4, drop: null, day: 1, won: 0 };

test('a Company is heard from aboard and from the city, and whoever leads says which site they set', () => {
  const lead = aboard(true);
  lead.missions.frame();
  assert.deepEqual(lead.seen.watched, ['vessel', { at: planned.at, kind: 'open', level: 1, drop: null }]);
  assert.equal(lead.seen.line, null, 'a room out of reach is nothing to one who walks the deck');
  const { missions, seen, stands, squad } = aboard(false);
  missions.frame();
  assert.deepEqual([seen.watched, missions.called], [['vessel', null], false]);
  const commanders = [
    { name: 'Harrow', player: 1, leads: true, at: 'vessel' },
    { name: 'Quill', player: 2, leads: false, at: 'vessel' },
  ];
  squad.rally = { player: 2, seat: null, commanders, planned, wait: null, start: null } as unknown as Rally;
  missions.frame();
  missions.frame();
  assert.deepEqual(seen.news, ['Harrow chose High Kite, Kestrel, on Grim. Go to a transmat pad to join.']);
  assert.deepEqual([missions.called, missions.pads.plate.detail], [true, 'PREPARING']);
  [stands.where, stands.whose] = ['city', 'quill'];
  missions.frame();
  assert.deepEqual([seen.watched, seen.left], [['city', null], 1], 'another Company has a room of its own');
  stands.where = null;
  missions.frame();
  assert.equal(seen.left, 2);
});

test('the way back from a mission is held until what it paid is in the player’s file', () => {
  const { seen, pass, missions } = back('out', ['Harrow', 'Quill']);
  pass(TRANSFER.cover + 1);
  assert.deepEqual([seen.home, seen.asked], [0, 0]);
  seen.paid = true;
  pass(0.1);
  pass(0.1);
  assert.deepEqual([seen.home, seen.asked], [0, 1], 'their file is read again, once');
  missions.renewed();
  pass(0.1);
  assert.equal(seen.home, 0, 'the deck is not there until the campaign plays on from the title');
  seen.aboard = true;
  pass(0.1);
  assert.deepEqual([seen.home, seen.left, missions.mission, missions.briefing.won], [1, 1, undefined, 1]);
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
  const gone = back(null, ['Harrow'], true);
  gone.pass(TRANSFER.cover);
  assert.equal(gone.seen.home, 1);
});
