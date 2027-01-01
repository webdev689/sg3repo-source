import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { setImmediate as settled } from 'node:timers/promises';
import { READ_MS, SocialLink, tiesOf } from './socialLink.ts';

/** Accounts that the test answers, one ask at a time. */
function asking() {
  const clock = new HandClock();
  const asks: { ask: string | null; answer: (body: Record<string, unknown> | string) => void; fail: () => void }[] = [];
  const social = (ask?: { ask: string; name: string }) =>
    new Promise<Record<string, unknown> | string>((answer, fail) => {
      asks.push({ ask: ask ? `${ask.ask} ${ask.name}` : null, answer, fail: () => fail(new Error('down')) });
    });
  const accounts = { social, revision: 0 };
  return { clock, asks, accounts, link: new SocialLink(accounts, clock) };
}

test('the accounts’ answer is taken with nothing of another shape in it', () => {
  const ties = tiesOf({
    username: 'Rey',
    friends: [{ name: 'Sol', online: true, city: 'open' }, { name: 'Tor', online: 1, city: 'moon' }, { name: 7 }, null],
    asking: ['Cal', '', 4],
    company: { leader: 'Rey', members: [{ name: 'Sol', online: true, city: 'full' }] },
    invites: 'Cal',
  });
  assert.deepEqual(ties, {
    username: 'Rey',
    friends: [
      { name: 'Sol', online: true, city: 'open' },
      { name: 'Tor', online: false, city: null },
    ],
    asking: ['Cal'],
    asked: [],
    company: { leader: 'Rey', members: [{ name: 'Sol', online: true, city: 'full' }] },
    invites: [],
    invited: [],
    blocked: [],
  });
  assert.equal(tiesOf({ username: null }).username, null);
});

test('friends are read each half minute the page is shown, and at once as it is shown again', async () => {
  const { clock, asks, link } = asking();
  link.shown(false);
  assert.equal(asks.length, 0, 'nothing before the first read');
  link.read();
  asks[0]!.answer({ username: 'Rey' });
  await settled();
  clock.advance(READ_MS);
  assert.equal(asks.length, 2);
  asks[1]!.fail();
  await settled();
  assert.equal(link.ties?.username, 'Rey', 'a read that fails leaves the last one');
  link.shown(true);
  clock.advance(READ_MS);
  assert.equal(asks.length, 2);
  link.shown(false);
  assert.equal(asks.length, 3);
  assert.equal(clock.waiting, 1);
});

const watch = {
  now: 1,
  planet: 'Raum',
  court: [],
  orbit: [],
  party: [],
  contacts: [],
  fill: true,
  radio: true,
  invites: true,
  leader: true,
  union: '',
  note: '',
};

test('incomplete AI data leaves the human roster intact and cannot attach a made-up pilot to a party', () => {
  const snapshot = { username: 'Sol', asking: ['Rey'] };
  assert.deepEqual(tiesOf({ ...snapshot, watch }).watch, watch);
  for (const problem of [{ fill: 1 }, { contacts: [{}] }, { party: [{ id: 'p7' }] }, { orbit: null }]) {
    const ties = tiesOf({ ...snapshot, watch: { ...watch, ...problem } });
    assert.deepEqual(ties, tiesOf(snapshot));
  }
});

test('a guest is not asked after again until something may have named them', async () => {
  const { clock, asks, link } = asking();
  link.read();
  asks[0]!.answer({ username: null });
  await settled();
  clock.advance(READ_MS);
  assert.equal(asks.length, 1);
  link.read();
  assert.equal(asks.length, 2);
});

test('an ask answered after a read made later is still told: how things stand is read again', async () => {
  const { asks, link } = asking();
  const done = link.ask('request', 'Sol');
  link.read();
  asks[1]!.answer({ username: 'Rey' });
  await settled();
  asks[0]!.answer({ username: 'Rey', asked: ['Sol'] });
  await settled();
  asks[2]!.answer({ username: 'Rey', asked: ['Sol'] });
  assert.equal(await done, null);
  assert.deepEqual(link.ties?.asked, ['Sol']);
});

for (const first of ['leave', 'poll']) {
  test(`a poll overlapping Leave cannot restore the Company or auto-fill when ${first} answers first`, async () => {
    const { asks, link, clock } = asking();
    const before = { username: 'Rey', company: { leader: 'Rey', members: [] }, watch: { ...watch, hosted: true } };
    const after = { username: 'Rey', company: null, watch: { ...watch, hosted: false, fill: false } };
    link.read();
    asks[0]!.answer(before);
    await settled();
    const done = link.ask('leave');
    clock.advance(READ_MS);
    assert.deepEqual(
      asks.map(({ ask }) => ask),
      [null, 'leave ', null],
    );
    if (first === 'poll') {
      asks[2]!.answer(before);
      await settled();
    }
    asks[1]!.answer(after);
    await settled();
    assert.deepEqual(link.ties, tiesOf(after));
    if (first === 'leave') {
      asks[2]!.answer(before);
      await settled();
    }
    assert.deepEqual(link.ties, tiesOf(after));
    assert.equal(asks.length, 4);
    asks[3]!.fail();
    assert.equal(await done, null);
    assert.deepEqual(link.ties, tiesOf(after));
  });
}

test('inspecting during Leave refreshes the selected record without restoring old crewmates', async () => {
  const { asks, link } = asking();
  const board = { canPost: true, hardest: 1, notices: [], volunteers: [] };
  const inspected = { name: 'Jax', faction: 'Jovian Syndicate', missions: 7, wins: 4, kills: 25, rescues: 3 };
  link.watchCourt(true, true, true);
  const left = link.ask('leave');
  const card = link.ask('inspect', 'Jax');
  asks[0]!.answer({ username: 'Rey', company: null });
  await settled();
  assert.equal(asks[2]!.ask, 'court Jax');
  const reply = { username: 'Rey', board, inspected };
  asks[1]!.answer({ ...reply, company: { leader: 'Jax', members: [{ name: 'Jax', online: true }] } });
  await card;
  assert.equal(link.ties?.company, null);
  asks[2]!.answer(reply);
  assert.equal(await left, null);
  assert.deepEqual(link.ties, tiesOf(reply));
});

test('an answer that comes after a newer one is no news, and a refusal changes nothing', async () => {
  const { asks, link } = asking();
  link.read();
  const done = link.ask('request', 'Sol');
  asks[1]!.answer({ username: 'Rey', asked: ['Sol'] });
  assert.equal(await done, null);
  asks[0]!.answer({ username: 'Rey' });
  await settled();
  assert.deepEqual(link.ties?.asked, ['Sol']);
  const refused = link.ask('request', 'Nobody');
  assert.equal(asks[2]!.ask, 'request Nobody');
  asks[2]!.answer('No player has that username.');
  assert.equal(await refused, 'No player has that username.');
  assert.deepEqual(link.ties?.asked, ['Sol']);
});

test('a session change hides the previous roster and rejects replies from the old account', async () => {
  const { asks, link, accounts } = asking();
  link.read();
  asks[0]!.answer({ username: 'Rey', blocked: ['Ace'] });
  await settled();
  assert.equal(link.ties?.username, 'Rey');
  const old = link.ask('block', 'Jax');
  accounts.revision++;
  assert.equal(link.ties, null);
  asks[1]!.answer({ username: 'Rey', blocked: ['Ace', 'Jax'] });
  assert.equal(await old, 'Account changed. Try again.');
  assert.equal(link.ties, null);
  link.read();
  asks[2]!.answer({ username: 'Pax' });
  await settled();
  assert.deepEqual(link.ties, tiesOf({ username: 'Pax' }));
});

test('Court notices expire after missed updates and an old visit cannot repopulate the board', async () => {
  const { link, clock, asks } = asking();
  const answer = { username: 'Rey', board: { canPost: true, hardest: 1, notices: [], volunteers: [] } };
  link.watchCourt(true);
  asks[0]!.answer(answer);
  await settled();
  assert.ok(link.ties?.board);
  clock.advance(17000);
  link.watchCourt(true);
  assert.equal(link.ties?.board, null);
  link.watchCourt(false);
  link.watchCourt(true);
  asks[1]!.answer(answer);
  await settled();
  assert.equal(link.ties?.board, null);
  asks[2]!.answer(answer);
  await settled();
  assert.ok(link.ties?.board);
  link.watchCourt(false);
  assert.equal(link.ties?.board, null);
  assert.equal(link.ties?.username, 'Rey');
});

test('Closed and superseded Court inspections cannot expose stale records, even after reopening the same player', async () => {
  const { link, asks, accounts } = asking();
  const board = { canPost: true, hardest: 1, notices: [], volunteers: [] };
  const inspected = { name: 'Jax', faction: 'Jovian Syndicate', missions: 7, wins: 4, kills: 25, rescues: 3 };
  const reply = { username: 'Rey', board, inspected };
  link.watchCourt(true);
  asks[0]!.answer(reply);
  await settled();
  assert.equal(link.ties?.inspected, null);
  const old = link.ask('inspect', 'Jax');
  await link.ask('inspect', '');
  const current = link.ask('inspect', 'Jax');
  asks[1]!.answer(reply);
  await old;
  assert.equal(link.ties?.inspected, null);
  asks[2]!.answer(reply);
  await current;
  assert.deepEqual(link.ties?.inspected, inspected);
  link.watchCourt(true, false);
  assert.equal(link.ties?.inspected, null);
  accounts.revision++;
  link.watchCourt(true);
  assert.equal(asks[3]!.ask, 'court ');
  asks[3]!.answer(reply);
  await settled();
  assert.equal(link.ties?.inspected, null);
});

test('A leader still hears volunteers after the board went unread for longer than it can be shown', async () => {
  const { link, clock, asks, accounts } = asking();
  const notice = { name: 'Rey', mode: 1, difficulty: 0, seats: 3, interested: false };
  const board = { canPost: true, hardest: 1, notices: [notice], volunteers: [] };
  link.watchCourt(true);
  asks[0]!.answer({ username: 'Rey', board });
  await settled();
  link.shown(true);
  clock.advance(60000);
  link.watchCourt(link.recruiting, false);
  assert.equal(link.ties?.board, null, 'an old board is not shown');
  assert.equal(link.recruiting, true, 'but the notice is still up as far as anyone knows');
  link.shown(false);
  asks[1]!.answer({ username: 'Rey', board: { ...board, volunteers: ['Jax'] } });
  await settled();
  const read = () => link.ties?.board?.volunteers;
  assert.deepEqual(read(), ['Jax']);
  clock.advance(9000);
  link.watchCourt(link.recruiting, false);
  asks[2]!.answer({ username: 'Rey', board: { ...board, notices: [] } });
  await settled();
  assert.equal(link.recruiting, false, 'the notice is down');
  accounts.revision++;
  assert.equal(link.recruiting, false);
});

test('Resuming before a post is confirmed keeps volunteer polling alive through the board refresh', async () => {
  const { link, asks } = asking();
  const board = { canPost: true, hardest: 1, notices: [], volunteers: [] };
  link.watchCourt(true);
  asks[0]!.answer({ username: 'Rey', board });
  await settled();
  assert.equal(link.recruiting, false);
  const posted = link.ask('post', '1/0');
  assert.equal(link.recruiting, true);
  link.watchCourt(link.recruiting, false);
  asks[1]!.answer({ username: 'Rey' });
  await settled();
  assert.equal(link.recruiting, true);
  const notice = { name: 'Rey', mode: 1, difficulty: 0, seats: 3, interested: false };
  asks[2]!.answer({ username: 'Rey', board: { ...board, notices: [notice] } });
  await posted;
  assert.equal(link.recruiting, true);
  link.watchCourt(false);
  assert.equal(link.recruiting, false);
});

test('Inspect keeps only public appearance fields and distinguishes an unknown Union from an independent commander', () => {
  const board = { canPost: true, hardest: 1, notices: [], volunteers: [] };
  const read = (inspected: unknown) => tiesOf({ username: 'Rey', board, inspected }).inspected;
  const look = { face: 0, skin: 3, hair: 4, beard: 5, color: 4, headset: 0, outfit: 8, officer: false };
  const sigil = { base: 1, mark: 2, tint: 3, pattern: 0, accent: 2, metal: 1, frame: 1 };
  const union = { name: 'Blue Haven', tag: 'BLUE', sigil, rank: 'Officer', outfit: true, insignia: false };
  const commander = { alias: 'Mercer', foundry: 'Jovian', vessel: 'Bright Star', livery: 47, modules: 63, look, union };
  const record = { name: 'Jax', faction: 'Jovian Syndicate', missions: 4, wins: 1, kills: 3, rescues: 7 };
  const inspect = (fields: object) => read({ ...record, commander: { ...commander, ...fields } });
  assert.deepEqual(inspect({ actor: 'hidden', look: { ...look, seed: 56 }, union: { ...union, log: [] } }), {
    ...record,
    commander,
  });
  assert.deepEqual(read(record), record);
  assert.equal(inspect({ union: null })?.commander?.union, null);
  for (const invalid of [
    { tag: 'NO' },
    { rank: 'Guest' },
    { outfit: 1 },
    { insignia: 'on' },
    { sigil: { ...sigil, actor: 3 } },
    { sigil: { ...sigil, pattern: 1024 } },
    { name: '<unsafe>' },
  ])
    assert.equal(inspect({ union: { ...union, ...invalid } })?.commander?.union, undefined);
  for (const invalid of [{ foundry: 'Dorset' }, { foundry: 'constructor' }, { alias: '<bad>' }])
    assert.deepEqual(inspect(invalid), record);
  for (const invalid of [{ face: 4 }, { skin: 6 }, { headset: 4 }, { outfit: 10 }, { beard: -1 }, { hair: '1' }])
    assert.equal(inspect({ look: { ...look, ...invalid } })?.commander?.look, undefined);
  for (const invalid of [{ modules: 64 }, { livery: 48 }, { vessel: 'SS <bad>' }, { livery: 1.5 }]) {
    const display = inspect(invalid)?.commander;
    assert.equal(display?.vessel, '');
    assert.deepEqual(display?.look, look);
  }
  const unavailable = { name: 'Jax', faction: 'Jovian Syndicate', commander, recordUnavailable: true };
  assert.deepEqual(read({ ...record, ...unavailable, kit: { weapon: 'unused' } }), unavailable);
  assert.equal(read({ ...unavailable, commander: undefined }), null);
  const returning = { ...unavailable, faction: 'Unpledged', commander: { ...commander, foundry: null, union: null } };
  assert.deepEqual(read(returning), returning);
  assert.deepEqual(inspect({ foundry: null }), record);
});
