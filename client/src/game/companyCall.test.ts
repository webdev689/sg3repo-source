import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mustered, Planned, Rally, Start } from '../../../shared/rooms/rally.ts';
import { cannotStart, callOf, CompanyNews, waitsFor } from './companyCall.ts';

const planned: Planned = { at: 'kestrel/high-kite', kind: 'open', level: 3, drop: null, day: 1, won: 0, cause: null };
const mate = (player: number, name: string, more: Partial<Mustered> = {}): Mustered => ({
  ...{ player, name, account: null, pledge: null, leads: player === 1, at: 'vessel', ready: false, down: false },
  ...{ mark: null, squad: [] },
  ...more,
});
const rallyOf = (player: number, more: Partial<Rally> = {}): Rally => ({
  ...{ player, commanders: [mate(1, 'Harrow'), mate(2, 'Quill')], locked: true, seat: null, planned, count: null },
  ...{ wait: null, start: null, refused: null, told: null, paid: 0 },
  ...more,
});

test('one who is elsewhere is called to the mission whoever leads chose, and whoever chose it is not', () => {
  assert.deepEqual(callOf(rallyOf(2)), {
    ...{ by: 'Harrow', at: planned.at, locked: true, world: 'Kestrel', site: 'High Kite', level: 3, only: null },
  });
  assert.equal(callOf(rallyOf(1)), null);
  assert.equal(callOf(rallyOf(2, { planned: null })), null);
  assert.equal(callOf(rallyOf(2, { refused: 'quiet' })), null, 'nobody is called to a mission that cannot begin');
  assert.equal(callOf(null), null);
  const pike = { id: 'p7', name: 'Pike' };
  assert.equal(callOf(rallyOf(1), pike)?.by, 'Pike', 'an AI whose party it is calls the player who leads the room');
  assert.equal(callOf(rallyOf(2), pike)?.by, 'Harrow');
  assert.equal(callOf(rallyOf(2), pike)?.pilot, undefined);
  const news = new CompanyNews(),
    planning = 'Pike is planning a mission at High Kite, Kestrel.';
  assert.equal(news.hears(rallyOf(1, { locked: false }), 'vessel', false, pike), planning);
  assert.equal(news.card?.phase === 'planning' && news.card.pilot, 'p7');
  assert.match(news.hears(rallyOf(1), 'vessel', false, pike)!, /^Pike chose High Kite, Kestrel, on Brutal\. Go to/);
});

test('one whose leader is still planning is told where, and called once it is locked in', () => {
  const news = new CompanyNews(),
    planning = rallyOf(2, { locked: false });
  const words = 'Harrow is planning a mission at High Kite, Kestrel.';
  assert.equal(news.hears(planning, 'vessel'), `${words} Mark a landing at the galaxy map.`);
  assert.equal(news.hears(rallyOf(2, { locked: false, planned: { ...planned, level: 1 } }), 'vessel'), null);
  assert.match(news.hears(rallyOf(2), 'vessel')!, /^Harrow chose High Kite, Kestrel, on Brutal\./);
  assert.equal(new CompanyNews().hears(planning, 'city'), words, 'nobody marks one from the city');
});

test('one who is ready reads whom they wait for, and why a mission cannot begin', () => {
  const waits = (commanders: Mustered[], more: Partial<Rally> = {}) => waitsFor(rallyOf(2, { commanders, ...more })),
    here = { at: 'pads', ready: true } as const,
    own = mate(2, 'Quill', here);
  assert.equal(waits([mate(1, 'Harrow'), own]), 'Waiting for Harrow');
  assert.equal(waits([mate(1, 'Harrow', here), own, mate(3, 'Osei', { at: 'pads' })]), 'Waiting for Osei');
  assert.equal(waits([mate(1, 'Harrow', here), own, mate(3, 'Osei')], { wait: 12 }), 'Waiting 12 s for Osei');
  assert.equal(waits([mate(1, 'Harrow', here), own]), 'Stand by');
  assert.equal(cannotStart('quiet', false), 'No fighting there now.');
  assert.match(cannotStart('quiet', true), /Plan another at the galaxy map\.$/);
});

test('each thing the Company does is told once, by where the player is', () => {
  const news = new CompanyNews();
  assert.equal(news.hears(null, 'vessel'), null);
  assert.equal(
    news.hears(rallyOf(2), 'vessel'),
    'Harrow chose High Kite, Kestrel, on Brutal. Go to a transmat pad to join.',
  );
  assert.equal(news.hears(rallyOf(2), 'vessel'), null);
  const wait = 'Your Company is ready and transmats in 30 seconds. Board your vessel to join.';
  assert.equal(news.hears(rallyOf(2, { wait: 30 }), 'city'), wait);
  assert.equal(news.hears(rallyOf(2, { wait: 29 }), 'city'), null, 'and not each second');
  assert.equal(news.hears(rallyOf(2), 'city'), null, 'they think again, about the same mission');
  assert.equal(news.hears(rallyOf(2, { wait: 30 }), 'city'), wait);
  assert.equal(news.hears(rallyOf(2, { planned: null }), 'city'), null);
  assert.equal(news.hears(rallyOf(2), 'city'), null, 'whoever leads was only joining the room again');
  const start = { number: 4, planned } as unknown as Start;
  assert.equal(news.hears(rallyOf(2, { start }), 'city'), 'Your Company went down to High Kite without you.');
  assert.equal(news.hears(rallyOf(2, { planned: null }), 'city'), null);
  news.forget();
  assert.equal(news.hears(rallyOf(2, { start, seat: 1 }), 'vessel'), null, 'one with a place on it knows');
});

test('one of another faction is told who can fight on a front between two, and is not called there', () => {
  const sides = { ours: 'Saturnian', theirs: 'Jovian', attacks: true, garrison: null } as const,
    fought = { ...planned, cause: { front: 4, sides } };
  const seen = (pledge: Mustered['pledge']) =>
    rallyOf(2, {
      planned: fought,
      commanders: [mate(1, 'Harrow', { pledge: 'Saturnian' }), mate(2, 'Quill', { pledge })],
    });
  assert.equal(callOf(seen('Saturnian'))!.only, null);
  assert.equal(callOf(seen('Dorset'))!.only, 'Saturnian');
  assert.equal(
    new CompanyNews().hears(seen('Dorset'), 'vessel'),
    'Harrow chose High Kite, Kestrel, on Brutal. Only Saturnian commanders can fight there.',
  );
});

test('whoever leads is told of one who waits at the pads for a mission', () => {
  const news = new CompanyNews(),
    commanders = [mate(2, 'Quill', { at: 'pads' }), mate(1, 'Harrow')];
  assert.equal(
    news.hears(rallyOf(1, { planned: null, commanders }), 'vessel'),
    'Quill is at the transmat pads, waiting for a mission.',
  );
  assert.equal(news.hears(rallyOf(2, { planned: null, commanders }), 'vessel'), null);
});

test('a single live call follows planning, readiness, the separate count, a cancelled departure and launch', () => {
  const changes: unknown[] = [];
  const news = new CompanyNews((card) => changes.push(card));
  const tell = (more: Partial<Rally>) => news.hears(rallyOf(2, more), 'vessel');
  assert.ok(tell({ locked: false }));
  assert.deepEqual(news.card, {
    kind: 'mission',
    phase: 'planning',
    by: 'Harrow',
    site: 'High Kite',
    world: 'Kestrel',
    level: 3,
    mode: 'open',
    hint: 'Mark a landing at the galaxy map.',
    seconds: null,
  });
  const changed = { ...planned, kind: 'expedition', level: 2 } as const;
  assert.equal(tell({ locked: false, planned: changed }), null);
  assert.deepEqual(changes.at(-1), { ...news.card, mode: 'expedition', level: 2 });
  assert.ok(tell({}));
  assert.ok(tell({ wait: 30 }));
  assert.equal(tell({ wait: 27 }), null);
  assert.deepEqual(changes.at(-1), { ...news.card, phase: 'ready', seconds: 27 });
  assert.ok(tell({ count: 3 }));
  assert.equal(tell({ count: 2 }), null);
  assert.deepEqual(changes.at(-1), { ...news.card, phase: 'departing', seconds: 2, hint: '' });
  assert.equal(tell({}), null);
  assert.deepEqual(changes.at(-1), { ...news.card, phase: 'locked', seconds: null });
  assert.equal(tell({ start: { number: 1, planned } as Start, seat: 1 }), null);
  assert.equal(changes.at(-1), null);
  assert.equal(news.card, null);
  assert.equal(tell({ refused: 'quiet' }), null);
});

test('only a waiting crewmate can ask the leader for a mission', () => {
  const news = new CompanyNews();
  assert.equal(
    news.hears(rallyOf(1, { planned: null, commanders: [mate(1, 'Harrow', { at: 'pads' })] }), 'vessel'),
    null,
  );
  assert.equal(news.card, null);
});

test('a lost room withdraws its countdown and the restored room supplies one fresh reading', () => {
  const changes: unknown[] = [];
  const news = new CompanyNews((card) => changes.push(card));
  assert.ok(news.hears(rallyOf(2, { wait: 30 }), 'vessel'));
  assert.equal(news.hears(null, 'vessel'), null);
  assert.deepEqual(changes, [null]);
  assert.match(news.hears(rallyOf(2, { wait: 23 }), 'vessel')!, /23 seconds/);
  assert.equal(news.hears(rallyOf(2, { wait: 22 }), 'vessel'), null);
  assert.deepEqual(changes, [null, news.card]);
});

test('a changed mission type or leader is a fresh lock at the same site and difficulty', () => {
  const news = new CompanyNews();
  const lock = (kind: Planned['kind'], name = 'Harrow') =>
    news.hears(rallyOf(2, { planned: { ...planned, kind }, commanders: [mate(1, name), mate(2, 'Quill')] }), 'vessel');
  assert.ok(lock('open'));
  assert.equal(news.hears(null, 'vessel'), null);
  assert.equal(lock('open'), null);
  assert.ok(lock('expedition'));
  assert.match(lock('expedition', 'Ada')!, /^Ada chose/);
  assert.equal(lock('expedition', 'Ada'), null);
});

test('a new room can reuse a flight number without losing its first deployment notice', () => {
  const news = new CompanyNews();
  const deploy = (receipt: string) =>
    news.hears(rallyOf(2, { start: { number: 1, receipt, planned } as Start }), 'city');
  assert.ok(deploy('first'));
  assert.equal(news.hears(null, 'city'), null);
  assert.equal(deploy('first'), null);
  assert.ok(deploy('second'));
  assert.equal(deploy('second'), null);
});
