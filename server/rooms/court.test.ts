import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hangarOf } from '../../shared/crew/hangar.ts';
import { CLOSES } from '../../shared/rooms/closes.ts';
import { SavesForTests, hosted, joined } from '../../shared/rooms/hostForTests.ts';
import { inputsBytes, walkBytes } from '../../shared/rooms/pageForTests.ts';
import { PLACEHOLDER_AWAY_MS } from '../../shared/rooms/roomHost.ts';
import { COURT_PLACES } from '../../shared/rooms/roomNames.ts';
import type { Flown } from '../accounts/vessels.ts';
import { openCourtDoor } from './court.ts';

/** A tick of the city's clock, and a little. */
const TICK_MS = 101;

/** Sol Court under the rooms' own host, with a file kept for each account named in `files`. */
function court(files: Record<string, unknown> = {}, door = openCourtDoor()) {
  const saves = new SavesForTests();
  for (const [account, file] of Object.entries(files)) saves.files.set(account, JSON.stringify(file));
  // The ticket `one` is an account named `One`; one spelled `guest…` has no username.
  const signIn = (ticket: string) => {
    const name = ticket.startsWith('guest') ? null : ticket[0]!.toUpperCase() + ticket.slice(1);
    return Promise.resolve({ account: ticket, name, slot: 0 });
  };
  return hosted(signIn, door, saves);
}

test('commanders in the city see each other by the name and Foundry their files keep, where their pages walk them', async () => {
  const { host, clock } = court({
    one: { alias: 'Kestrel', pledge: 'Jovian', haul: { bank: { credits: 435 } } },
    two: { alias: 'Harrow', pledge: null },
  });
  const [first, second] = [await joined(host, 'a', 'one'), await joined(host, 'b', 'two')];
  host.message(first, walkBytes({ x: 1.5, z: 18, walking: true, look: [1, 0, 2, 0, 3, 1, 1] }));
  clock.advance(TICK_MS);
  assert.deepEqual(
    second.people().map(({ name }) => name),
    ['Kestrel'],
    'one who has not said where they are is not there yet',
  );
  host.message(second, walkBytes({ x: -4, z: 2 }));
  clock.advance(TICK_MS);
  const look = [1, 0, 2, 0, 3, 1, 1];
  assert.deepEqual(first.people(), [
    {
      player: first.welcome().player,
      account: 'One',
      name: 'Kestrel',
      pledge: 'Jovian',
      x: 1.5,
      z: 18,
      walking: true,
      look,
      level: 3,
      title: 0,
    },
    {
      player: second.welcome().player,
      account: 'Two',
      name: 'Harrow',
      pledge: null,
      x: -4,
      z: 2,
      walking: false,
      look: [0, 2, 1, 1, 1, 0, 4],
      level: 1,
      title: 0,
    },
  ]);
  assert.deepEqual(second.people(), first.people());
});

test('one who leaves is gone at the next tick', async () => {
  const { host, clock } = court({ one: { alias: 'Kestrel' }, two: { alias: 'Harrow' } });
  const [first, second] = [await joined(host, 'a', 'one'), await joined(host, 'b', 'two')];
  for (const page of [first, second]) host.message(page, walkBytes());
  clock.advance(TICK_MS);
  assert.equal(first.people().length, 2);
  host.closed(second);
  clock.advance(TICK_MS);
  assert.deepEqual(
    first.people().map(({ name }) => name),
    ['Kestrel'],
  );
});

test('a callsign others should not read, or none, is shown as Commander', async () => {
  const files = {
    one: { alias: 'Admin1' },
    two: { alias: 'sh1t_head' },
    three: { alias: 7 },
    four: 'nonsense',
    five: { alias: 'Kes\u202etrel' },
    six: { alias: 'K'.repeat(19) },
  };
  const { host, clock } = court(files);
  const pages = [];
  for (const account of [...Object.keys(files), 'nobody']) pages.push(await joined(host, account, account));
  for (const page of pages) host.message(page, walkBytes());
  clock.advance(TICK_MS);
  assert.deepEqual(
    pages[0]?.people().map(({ name }) => name),
    Array.from({ length: 7 }, () => 'Commander'),
  );
});

test('a commander wears the title their page says, if the missions they are paid for have earned it', async () => {
  const paid = (credits: unknown) => ({ alias: 'Kestrel', haul: { bank: { credits } } });
  const files = { one: paid(4590), two: paid(4590), three: paid(400), four: paid('all of it') };
  const { host, clock } = court(files);
  const pages = [];
  for (const account of Object.keys(files)) pages.push(await joined(host, account, account));
  // Two level titles, one of level 10 and one of 15, on commanders of levels 10, 10, 3 and 1.
  for (const [index, title] of [8, 9, 8, 7].entries()) host.message(pages[index]!, walkBytes({ title }));
  clock.advance(TICK_MS);
  assert.deepEqual(
    pages[0]?.people().map(({ level, title }) => [level, title]),
    [
      [10, 8],
      [10, 0],
      [3, 0],
      [1, 0],
    ],
  );
});

test('a Foundry there is none of is no pledge', async () => {
  const { host, clock } = court({ one: { alias: 'Kestrel', pledge: 'constructor' } });
  const page = await joined(host, 'a', 'one');
  host.message(page, walkBytes());
  clock.advance(TICK_MS);
  assert.equal(page.people()[0]?.pledge, null);
});

test('a place or a look no page sends is not taken as one', async () => {
  const { host, clock } = court({ one: { alias: 'Kestrel' } });
  for (const bad of [
    walkBytes({ x: Number.NaN }),
    walkBytes({ z: Number.POSITIVE_INFINITY }),
    walkBytes({ x: 101 }),
    walkBytes({ yaw: Number.NaN }),
    walkBytes({ look: [0, 0] }),
    walkBytes({ look: [0, 0, 0, 0, 0, 0, 200] }),
    inputsBytes([{ sequence: 1, fingerprint: 1n }]),
    new Uint8Array(40),
  ]) {
    const page = await joined(host, 'a', 'one');
    host.message(page, bad);
    clock.advance(TICK_MS);
    assert.deepEqual(page.closed, CLOSES.notAMessage);
  }
});

test('the city holds as many as the owner set, and no more', async () => {
  const { host } = court();
  for (let place = 0; place < COURT_PLACES; place++)
    assert.equal((await joined(host, `network-${place}`)).closed, null, `place ${place + 1}`);
  assert.equal(host.takes('one-more', COURT_PLACES), false);
  assert.deepEqual((await joined(host, 'one-more')).closed, CLOSES.full);
});

test('a deck holds as many as its door says, and names its vessel once that is known', async () => {
  let vessel: Flown | null = null;
  const { host, clock } = court(
    {},
    openCourtDoor(2, () => vessel),
  );
  const [page] = [await joined(host, 'a', 'one'), await joined(host, 'b', 'two')];
  assert.deepEqual((await joined(host, 'c', 'three')).closed, CLOSES.full);
  host.message(page, walkBytes());
  clock.advance(TICK_MS);
  assert.equal(page.vessel(), null);
  const lifts = hangarOf({ pantherSupply: 3, mastiff: 1 });
  for (const [pledge, hangar] of [
    ['Jovian', 3],
    [null, lifts],
  ] as const) {
    vessel = { name: 'Night Heron', livery: 3, pledge, modules: 5, planet: 'Kestrel', hangar, interior: 26 };
    clock.advance(TICK_MS);
    assert.deepEqual(page.vessel(), vessel);
  }
});

test('a message past what an honest page sends is refused unread', async () => {
  const { host } = court();
  const page = await joined(host);
  host.message(page, new Uint8Array(513));
  assert.deepEqual(page.closed, CLOSES.tooBig);
});

test('a page that says where it is once a second is let go: a word buys two ticks', async () => {
  const { host, clock } = court();
  const page = await joined(host);
  for (let passed = 0; passed <= 1.5 * PLACEHOLDER_AWAY_MS; passed += 1000) {
    host.message(page, walkBytes());
    clock.advance(1000);
  }
  assert.deepEqual(page.closed, CLOSES.away);
});

test('a page that says where its commander is keeps its place, and one gone quiet gives it back', async () => {
  const { host, clock } = court();
  const [here, quiet] = [await joined(host, 'a'), await joined(host, 'b')];
  for (let passed = 0; passed <= PLACEHOLDER_AWAY_MS + 2000; passed += TICK_MS) {
    host.message(here, walkBytes());
    clock.advance(TICK_MS);
  }
  assert.equal(here.closed, null);
  assert.deepEqual(quiet.closed, CLOSES.away);
});

test('a guest is there with no username, as nothing can be asked of one', async () => {
  const { host, clock } = court({ guest1: { alias: 'Tor' } });
  const page = await joined(host, 'a', 'guest1');
  host.message(page, walkBytes());
  clock.advance(TICK_MS);
  const [person] = page.people();
  assert.deepEqual([person?.name, person?.account], ['Tor', null]);
});
