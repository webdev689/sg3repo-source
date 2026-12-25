import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mustered, Planned, Rally, Start } from '../../../shared/rooms/rally.ts';
import { callOf, CompanyNews } from './companyCall.ts';

const planned: Planned = { at: 'kestrel/high-kite', kind: 'open', level: 3, drop: null, day: 1, won: 0 };
const mate = (player: number, name: string, more: Partial<Mustered> = {}): Mustered => ({
  ...{ player, name, account: null, pledge: null, leads: player === 1, at: 'vessel', ready: false, down: false },
  ...{ mark: null, squad: [] },
  ...more,
});
const rallyOf = (player: number, more: Partial<Rally> = {}): Rally => ({
  ...{ player, commanders: [mate(1, 'Harrow'), mate(2, 'Quill')], led: false, seat: null, planned, count: null },
  ...{ wait: null, start: null, refused: false, paid: 0 },
  ...more,
});

test('one who is elsewhere is called to the mission whoever leads chose, and whoever chose it is not', () => {
  assert.deepEqual(callOf(rallyOf(2)), { by: 'Harrow', world: 'Kestrel', site: 'High Kite', level: 3 });
  assert.equal(callOf(rallyOf(1)), null);
  assert.equal(callOf(rallyOf(2, { planned: null })), null);
  assert.equal(callOf(null), null);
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

test('whoever leads is told of one who waits at the pads for a mission', () => {
  const news = new CompanyNews(),
    commanders = [mate(2, 'Quill', { at: 'pads' }), mate(1, 'Harrow')];
  assert.equal(
    news.hears(rallyOf(1, { planned: null, commanders }), 'vessel'),
    'Quill is at the transmat pads, waiting for a mission.',
  );
  assert.equal(news.hears(rallyOf(2, { planned: null, commanders }), 'vessel'), null);
});
