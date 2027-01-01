import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Paused } from '../platform/messages.ts';
import { pausedAt } from './pausedForTests.ts';
import { seal, relayFace, panels } from './relayFace.ts';
import { atelierStage } from './envoyPanel.ts';
import { socialView, soloRoster } from '../platform/social.ts';
import { groupList } from './socialPanel.ts';

test('a vessel visitor and a Court visitor get the same four terminal choices with their own identity', () => {
  for (const context of ['city', 'vessel']) {
    const face = relayFace({ context, alias: '<Vale>', vesselName: 'Hope & Dust' } as Paused, -1);
    assert.deepEqual(
      Array.from(face.matchAll(/data-key="(\d)"/g), (match) => match[1]),
      ['0', '1', '2', '3'],
    );
    for (const name of panels) assert.ok(face.includes(name));
    assert.ok(face.includes(context === 'city' ? 'Sol Court' : 'Hope &amp; Dust'));
    assert.match(face, /&lt;Vale&gt;/);
    assert.doesNotMatch(face, /<Vale>/);
  }
  const desk = atelierStage();
  for (const id of ['evBoard', 'evAccess', 'evNotice', 'evExit']) assert.ok(desk.includes('id="' + id + '"'));
  assert.doesNotMatch(desk, /evTalk|Town square|evTrade/);
});

test('a nearby orbit listing opens the live posting and interest controls and never leaks into a mission', () => {
  const sample = {
    ...soloRoster('Vale', 'orbit', 'Iron Vow'),
    account: 'named' as const,
    postedBy: 'Vale',
    departures: {
      notices: [{ name: 'Ivo', mode: 1, difficulty: 1, seats: 3, interested: false }],
      hardest: 2,
      canPost: true,
      volunteers: [],
    },
  };
  const board = groupList(socialView(sample), 'union');
  assert.match(board, /data-notice="post"/);
  assert.match(board, /data-notice="interest" data-target="@Ivo"/);
  assert.doesNotMatch(groupList(socialView({ ...sample, place: 'mission' }), 'union'), /data-notice/);
});

test('the four physical keys and their active headers retain distinct silhouettes and shortcut labels', () => {
  const visitor = { context: 'city', alias: 'Vale' } as Paused;
  const home = relayFace(visitor, -1);
  const icons = panels.map((label, index) => {
    const icon = seal(index);
    assert.ok(home.includes(icon));
    assert.ok(home.includes('aria-keyshortcuts="' + (index + 1) + '"'));
    const active = relayFace(visitor, index);
    assert.ok(active.includes(icon));
    assert.ok(active.includes('id="rlHeading">' + label + '</h2>'));
    assert.ok(!active.includes('class="rlKeys"'));
    return icon;
  });
  assert.equal(new Set(icons).size, 4);
});

test('First Watch highlights the real Cosmetic Shop without displacing another service', () => {
  const home = (reviewShop: boolean) =>
    relayFace(pausedAt('orbit', { context: 'city', alias: 'Vale', terminal: { outfits: [], reviewShop } }), -1);
  assert.match(home(true), /data-key="1" data-watch/);
  assert.match(home(true), /Shards in satchels on online missions/);
  assert.doesNotMatch(home(false), /data-watch/);
});
