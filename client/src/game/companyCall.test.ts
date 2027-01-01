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
  assert.equal(callOf(rallyOf(1), 'Pike')?.by, 'Pike', 'an AI whose party it is calls the player who leads the room');
  assert.equal(callOf(rallyOf(2), 'Pike')?.by, 'Harrow');
  const news = new CompanyNews(),
    planning = 'Pike is planning a mission at High Kite, Kestrel.';
  assert.equal(news.hears(rallyOf(1, { locked: false }), 'vessel', false, 'Pike'), planning);
  assert.match(news.hears(rallyOf(1), 'vessel', false, 'Pike')!, /^Pike chose High Kite, Kestrel, on Brutal\. Go to/);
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
