import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatAsk, ChatState } from '../platform/chat.ts';
import { pilotName } from '../platform/pilotGlyph.ts';
import { ChatBook } from './chatBook.ts';
import { chatRow } from './chatPanel.ts';

const court: ChatState = {
  kind: 'chatState',
  here: 'court',
  self: 'Rae',
  location: 'Sol Court',
  company: true,
  blocked: [],
};
const one = { id: 'one', name: 'Ace', text: 'On deck.', at: 1 };
const two = { id: 'two', name: 'Rae', text: 'All aboard.', at: 2 };
const city = { self: 'Rae', scope: 'city', lines: [one] };
const crew = { self: 'Rae', scope: 'company', lines: [two] };

function start(state: ChatState = court) {
  const asks: ChatAsk[] = [];
  const book = new ChatBook((ask) => asks.push(ask));
  book.changed(state);
  book.read();
  return { book, asks };
}

test('only named players in the current room and Company can read, one poll per channel at a time', () => {
  const { book, asks } = start();
  book.read();
  assert.deepEqual(
    asks.map((ask) => ask.channel),
    ['court', 'company'],
  );
  assert.equal(book.select('orbit'), false);
  assert.deepEqual(start({ ...court, self: '' }).asks, []);
  assert.deepEqual(start({ ...court, here: null }).asks, []);
  assert.deepEqual(
    start({ ...court, here: 'mission' }).asks.map((ask) => ask.channel),
    ['company'],
  );
  assert.deepEqual(
    start({ ...court, here: 'orbit', company: false }).asks.map((ask) => ask.channel),
    ['orbit'],
  );
});

test('a draft cannot follow a player to a different audience, including another copy of the same place', () => {
  const { book, asks } = start();
  book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
  book.heard({ kind: 'chatAnswer', ask: 2, answer: crew });
  book.select('company');
  book.room.draft = 'This is private';
  book.select('court');
  assert.equal(book.room.draft, '');
  book.select('company');
  assert.equal(book.room.draft, 'This is private');
  book.read();
  book.heard({ kind: 'chatAnswer', ask: asks.at(-1)!.ask, answer: { ...crew, scope: 'other' } });
  assert.equal(book.room.draft, '');
  book.changed({ ...court, here: 'orbit', location: 'Raum' });
  book.heard({ kind: 'chatAnswer', ask: 3, answer: city });
  assert.equal(book.rooms.court.feed, null);
  assert.equal(book.channel, 'orbit');
});

test('a late read never undoes a send and no unsent text is echoed or discarded after rejection', () => {
  const { book, asks } = start();
  book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
  book.read();
  book.room.draft = 'All  aboard.';
  book.send();
  book.send();
  assert.deepEqual(asks.at(-1), { kind: 'chat', ask: 4, channel: 'court', scope: 'city', text: two.text });
  assert.deepEqual(book.room.feed, city);
  book.heard({ kind: 'chatAnswer', ask: 4, answer: 'Too fast.' });
  assert.equal(book.room.draft, 'All  aboard.');
  book.send();
  const accepted = { ...city, lines: [one, two] };
  book.heard({ kind: 'chatAnswer', ask: 5, answer: accepted });
  book.heard({ kind: 'chatAnswer', ask: 3, answer: city });
  assert.deepEqual(book.room.feed, accepted);
  assert.equal(book.room.draft, '');
});

test('a refusal for a stale room or account discards the audience and its draft', () => {
  const { book } = start();
  book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
  book.room.draft = 'Hello';
  book.send();
  book.heard({ kind: 'chatAnswer', ask: 3, answer: 'Moved.', reset: true });
  assert.equal(book.room.feed, null);
  assert.equal(book.room.draft, '');
  book.read();
  book.heard({ kind: 'chatAnswer', ask: 4, answer: { ...city, self: 'Unsure' } });
  assert.equal(book.room.feed, null);
});

test('mute hides a name in every channel, blocks and reports use the actual sender or original message ID', () => {
  const { book, asks } = start();
  book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
  book.heard({ kind: 'chatAnswer', ask: 2, answer: crew });
  book.moderate('one', 'mute');
  assert.equal(book.visible(one), false);
  book.read();
  book.heard({ kind: 'chatAnswer', ask: 4, answer: { ...crew, lines: [two, one] } });
  assert.equal(book.rooms.company.unread, 0);
  book.select('company');
  assert.equal(book.visible(one), false);
  book.muted.clear();
  book.moderate('two', 'report');
  book.moderate('unknown', 'block');
  assert.equal(asks.length, 4);
  book.moderate('one', 'report');
  assert.deepEqual(asks.at(-1), { kind: 'chat', channel: 'company', ask: 5, scope: 'company', id: 'one' });
  book.heard({ kind: 'chatAnswer', ask: 5, answer: true });
  assert.deepEqual(book.room.feed?.lines, [two]);
  book.select('court');
  book.moderate('one', 'block');
  assert.deepEqual(asks.at(-1), { kind: 'chat', channel: 'court', ask: 6, scope: 'city', block: 'Ace' });
  book.heard({ kind: 'chatAnswer', ask: 6, answer: true });
  assert.equal(book.visible(one), false);
  book.changed({ ...court, self: 'Other' });
  assert.equal(book.visible(one), true);
  assert.equal(book.room.feed, null);
});

test('the inactive tab counts only newly received lines in the same audience', () => {
  const { book } = start();
  book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
  book.heard({ kind: 'chatAnswer', ask: 2, answer: crew });
  book.read();
  book.heard({ kind: 'chatAnswer', ask: 4, answer: { ...crew, lines: [two, one] } });
  assert.equal(book.rooms.company.unread, 1);
  book.select('company');
  assert.equal(book.room.unread, 0);
});

test('a line stays plain text, even if its body looks like tags, and hidden control marks cannot be sent', () => {
  const row = chatRow({ ...one, text: '<img src="missing"> & <button>Block</button>' }, court.self);
  assert.doesNotMatch(row, /<img|<button>Block/);
  assert.match(row, /&lt;img src=&quot;missing&quot;&gt; &amp;/);
  const { book, asks } = start();
  book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
  book.room.draft = 'one\u202etwo';
  book.send();
  assert.equal(asks.length, 2);
  book.room.draft = '//same';
  book.send();
  assert.equal(asks.at(-1)?.text, '/same');
});

test('closing chat forgets the old audience, including replies still in flight', () => {
  const { book } = start();
  book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
  book.room.draft = 'A private message';
  book.close();
  book.heard({ kind: 'chatAnswer', ask: 2, answer: crew });
  assert.equal(book.rooms.company.feed, null);
  assert.equal(book.room.feed, null);
  assert.equal(book.room.draft, '');
});

test('losing Company while writing there requests dismissal, including when it is the only channel', () => {
  for (const here of ['court', 'mission'] as const) {
    const { book, asks } = start({ ...court, here });
    book.select('company');
    book.heard({ kind: 'chatAnswer', ask: asks.at(-1)!.ask, answer: crew });
    book.room.draft = 'Private';
    assert.equal(book.changed({ ...court, here, company: false }), true);
    assert.equal(book.rooms.company.feed, null);
    assert.equal(book.rooms.company.draft, '');
    assert.equal(book.room.draft, '');
  }
});

test('a stale heartbeat after warp can neither display nor accept chat in the previous orbit', () => {
  const { book, asks } = start({ ...court, here: 'orbit', company: false, location: 'Raum' });
  for (const answer of [city, { ...city, planet: 'Nacre' }]) {
    book.heard({ kind: 'chatAnswer', ask: asks.at(-1)!.ask, answer });
    assert.equal(book.room.feed, null);
    book.room.draft = 'Who is here?';
    book.send();
    assert.equal(book.room.pending, null);
    book.read();
  }
  book.heard({ kind: 'chatAnswer', ask: asks.at(-1)!.ask, answer: { ...city, planet: 'Raum' } });
  assert.deepEqual(book.rooms.orbit.feed, { ...city, planet: 'Raum' });
  book.room.draft = 'All aboard';
  book.send();
  assert.deepEqual(asks.at(-1), { kind: 'chat', ask: 4, channel: 'orbit', scope: 'city', text: 'All aboard' });
  book.heard({ kind: 'chatAnswer', ask: 4, answer: { ...city, planet: 'Raum', scope: 'other' } });
  assert.equal(book.room.feed, null);
  assert.equal(book.room.draft, '');
});

test('expiration or an unexpected account invalidates every channel and pending poll until reopening', () => {
  for (const answer of [{ answer: 'Sign in again.', expired: true }, { answer: { ...city, self: 'Other' } }]) {
    const { book, asks } = start();
    book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
    book.heard({ kind: 'chatAnswer', ask: 2, answer: crew });
    book.read();
    book.select('company');
    book.room.draft = 'Private';
    book.heard({ kind: 'chatAnswer', ask: 3, ...answer });
    book.heard({ kind: 'chatAnswer', ask: 4, answer: crew });
    assert.equal(book.room.feed, null);
    assert.equal(book.room.draft, '');
    assert.equal(book.rooms.court.feed, null);
    book.read();
    assert.equal(asks.length, 4);
    book.close();
    book.read();
    assert.equal(asks.length, 6);
  }
});

test('a new session for the same username clears the draft and session mutes', () => {
  const { book } = start({ ...court, session: 1 });
  book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
  book.moderate(one.id, 'mute');
  book.room.draft = 'Private';
  assert.equal(book.changed({ ...court, session: 2 }), true);
  assert.equal(book.muted.size, 0);
  assert.equal(book.room.feed, null);
  assert.equal(book.room.draft, '');
});

test('unread counts follow visible history through moderation and expiry, even with a poll in flight', () => {
  for (const action of ['mute', 'block', 'expire'] as const) {
    const { book } = start();
    book.heard({ kind: 'chatAnswer', ask: 1, answer: city });
    book.heard({ kind: 'chatAnswer', ask: 2, answer: crew });
    book.read();
    book.heard({ kind: 'chatAnswer', ask: 4, answer: { ...crew, lines: [two, one] } });
    assert.equal(book.rooms.company.unread, 1);
    book.read();
    if (action === 'mute') book.moderate(one.id, 'mute');
    if (action === 'block') book.changed({ ...court, blocked: [one.name] });
    book.heard({ kind: 'chatAnswer', ask: 5, answer: action === 'expire' ? crew : { ...crew, lines: [two, one] } });
    assert.equal(book.rooms.company.unread, 0);
    if (action === 'block') {
      assert.deepEqual(book.rooms.company.feed?.lines, [two]);
      assert.deepEqual(book.rooms.court.feed?.lines, []);
    }
  }
});

test('muting a human also hides linked replies and unread counts across channels until unmuted', () => {
  const { book } = start();
  const reply = { id: 'voice', name: 'Ward', pilot: 'p9', text: 'o7', at: 3, source: one.id };
  const feed = { ...city, lines: [one, reply] };
  book.heard({ kind: 'chatAnswer', ask: 1, answer: feed });
  book.heard({ kind: 'chatAnswer', ask: 2, answer: crew });
  book.read();
  book.heard({ kind: 'chatAnswer', ask: 4, answer: { ...crew, lines: [one, two, reply] } });
  assert.equal(book.rooms.company.unread, 2);
  book.moderate(one.id, 'mute');
  assert.equal(book.rooms.company.unread, 0);
  assert.equal(book.visible(reply), false);
  book.muted.clear();
  assert.equal(book.visible(reply), true);
  book.moderate(one.id, 'report');
  book.heard({ kind: 'chatAnswer', ask: 5, answer: true });
  assert.deepEqual(book.room.feed?.lines, []);
  book.changed({ ...court, blocked: [one.name] });
  assert.deepEqual(book.rooms.company.feed?.lines, [two]);
});

test('a player and a commander of one name are muted, blocked and answered apart', () => {
  const { book, asks } = start();
  const twin = { ...two, id: 'twin', name: one.name, pilot: 'p9', at: 4 };
  const own = { ...twin, id: 'own', name: court.self, pilot: 'p3', at: 5 };
  book.heard({ kind: 'chatAnswer', ask: 1, answer: { ...city, lines: [one, twin, own] } });
  book.moderate(twin.id, 'mute');
  assert.deepEqual(
    [one, twin, own].map((line) => book.visible(line)),
    [true, false, true],
  );
  assert.deepEqual([...book.muted], [['ai:p9', one.name]]);
  book.muted.clear();
  book.changed({ ...court, blocked: ['ai:p9'] });
  assert.deepEqual(book.room.feed?.lines, [one, own]);
  book.moderate(own.id, 'block');
  assert.equal(asks.at(-1)?.pilot, 'p3', 'a commander who has the name of the player is not the player');
  const ask = asks.at(-1)!.ask;
  book.heard({ kind: 'chatAnswer', ask, answer: true });
  assert.equal(book.visible(own), false, 'a block takes at once the one it was for');
  assert.equal(book.visible({ ...one, name: court.self }), true, 'and not the player of the same name');
});

test('radio opt-out prunes delayed AI lines while preserving human messages and the current draft', () => {
  const { book, asks } = start();
  const pilot = { id: 'voice', name: 'Ward', pilot: 'p9', text: 'o7', at: 2 };
  const feed = { ...city, lines: [one, pilot] };
  book.heard({ kind: 'chatAnswer', ask: 1, answer: feed });
  book.room.draft = 'still here';
  book.read();
  book.changed({ ...court, radio: false });
  assert.deepEqual(book.room.feed?.lines, [one]);
  book.heard({ kind: 'chatAnswer', ask: 3, answer: feed });
  assert.deepEqual(book.room.feed?.lines, [one]);
  assert.equal(book.room.draft, 'still here');
  book.changed(court);
  book.read();
  book.heard({ kind: 'chatAnswer', ask: 4, answer: feed });
  book.moderate(pilot.id, 'block');
  assert.deepEqual(asks.at(-1), {
    kind: 'chat',
    ask: 5,
    scope: 'city',
    channel: 'court',
    block: pilot.name,
    pilot: 'p9',
  });
});

test('local radio controls use the active Company channel without consuming the text draft', () => {
  const { book, asks } = start({ ...court, here: 'mission', session: 9 });
  const line = { ...one, name: 'Voss', pilot: 'p1' };
  book.heard({ kind: 'chatAnswer', ask: 1, answer: { ...crew, lines: [line] } });
  book.room.draft = 'Keep this draft';
  book.radio('report');
  assert.deepEqual(asks.at(-1), { kind: 'chat', ask: 2, channel: 'company', scope: 'company', localAir: 'report' });
  book.heard({ kind: 'chatAnswer', ask: 2, answer: 'Radio check queued locally.' });
  assert.equal(book.room.draft, 'Keep this draft');
  assert.equal(book.room.message, 'Radio check queued locally.');
  book.moderate('one', 'mute');
  assert.deepEqual(asks.at(-1)?.airMute, { pilot: 'p1', muted: true, session: 9 });
  book.airMute(line.pilot, false);
  assert.deepEqual(asks.at(-1)?.airMute, { pilot: 'p1', muted: false, session: 9 });
  const old = asks.length;
  book.changed(court);
  book.radio('report');
  assert.equal(asks.length, old);
  assert.ok(asks.every((ask) => !ask.text));
});

test('chat identifies only a verified pilot, independently of callsign and Union tag', () => {
  const sender = { ...one, name: '[AI] Rae', pilot: 'p0', tag: 'BEAM' };
  const row = chatRow(sender, court.self);
  assert.ok(row.includes(pilotName('Rae [BEAM]')));
  assert.match(row, /aria-label="Actions for Rae \[BEAM\], AI commander"/);
  assert.doesNotMatch(row, /\[AI\]|ai:p0/);
  for (const line of [two, { ...two, pilot: 'p003' }, { ...two, name: 'p3' }])
    assert.doesNotMatch(chatRow(line, court.self), /<sg-pilot/);
  const untrusted = chatRow({ ...sender, name: '<b>"Test"' }, court.self);
  assert.ok(untrusted.includes(pilotName('&lt;b&gt;&quot;Test&quot; [BEAM]')));
  assert.doesNotMatch(untrusted, /<b>/);
  const { book } = start();
  book.heard({ kind: 'chatAnswer', ask: 1, answer: { ...city, lines: [sender] } });
  book.moderate(one.id, 'mute');
  assert.deepEqual([...book.muted], [['ai:p0', 'Rae']]);
  assert.doesNotMatch(book.room.message, /\[AI\]|ai:p0/);
});
