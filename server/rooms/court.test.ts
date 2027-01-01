import assert from 'node:assert/strict';
import { test } from 'node:test';
import { founderGlyph } from '../../shared/crew/marketBanners.ts';
import { hangarOf } from '../../shared/crew/hangar.ts';
import { CLOSES } from '../../shared/rooms/closes.ts';
import { SavesForTests, hosted, joined, settled } from '../../shared/rooms/hostForTests.ts';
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
    one: {
      alias: 'Kestrel',
      pledge: 'Jovian',
      haul: { bank: { credits: 435 } },
      wardrobe: { outfit: 1 << 1, headset: 1 << 1 },
    },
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
      busy: false,
      glyph: 0,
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
      busy: false,
      glyph: 0,
    },
  ]);
  assert.deepEqual(second.people(), first.people());
});

test('the court and vessel show only this visitor’s issued uniform or bought outfits, including old Envoy receipts', async () => {
  for (const places of [COURT_PLACES, 4]) {
    const { host, clock } = court(
      {
        one: { save: 'orbit', intro: {}, wardrobe: { outfit: (1 << 5) | (1 << 8), headset: 1 << 1 } },
        two: { wardrobe: { outfit: 1 << 3, headset: 1 << 1 } },
      },
      openCourtDoor(places),
    );
    const first = await joined(host, 'a', 'one');
    const second = await joined(host, 'b', 'two');
    for (const [choice, a, b] of [
      [8, 8, 4],
      [5, 5, 4],
      [3, 0, 2],
      [2, 0, 2],
      [6, 0, 4],
      [9, 0, 4],
    ] as const) {
      const look = [1, 0, 2, 0, 3, 1, choice];
      for (const page of [first, second]) host.message(page, walkBytes({ look }));
      clock.advance(TICK_MS);
      for (const page of [first, second]) {
        assert.deepEqual(
          page.people().map((person) => person.look),
          [a, b].map((id) => [...look.slice(0, 6), id]),
        );
      }
    }
  }
});

test('the court and vessel show headwear only on whoever bought it', async () => {
  for (const places of [COURT_PLACES, 4]) {
    const { host, clock } = court({ one: { wardrobe: { headset: 1 << 2 } }, two: {} }, openCourtDoor(places));
    const first = await joined(host, 'a', 'one');
    const second = await joined(host, 'b', 'two');
    for (const [choice, a, b] of [
      [0, 0, 0],
      [2, 2, 0],
      [3, 0, 0],
      [31, 0, 0],
    ] as const) {
      for (const page of [first, second]) host.message(page, walkBytes({ look: [1, 0, 2, 0, 3, choice, 4] }));
      clock.advance(TICK_MS);
      assert.deepEqual(
        second.people().map((person) => person.look[5]),
        [a, b],
        `headwear ${choice} in a room of ${places}`,
      );
    }
  }
});

test('Sol Court and the vessel accept only glyphs granted to the player who wears them', async () => {
  const signIn = (account: string) =>
    Promise.resolve({
      account,
      slot: 0,
      glyphs: account === 'early' ? [founderGlyph] : [3],
    });
  for (const places of [COURT_PLACES, 4]) {
    const { host, clock } = hosted(signIn, openCourtDoor(places));
    const early = await joined(host, 'a', 'early');
    const late = await joined(host, 'b', 'late');
    for (const glyph of [founderGlyph, 3, 255, 0]) {
      for (const page of [early, late]) host.message(page, walkBytes({ glyph }));
      clock.advance(TICK_MS);
      const expected = [glyph === founderGlyph ? founderGlyph : 0, glyph === 3 ? 3 : 0];
      for (const page of [early, late])
        assert.deepEqual(
          page.people().map((person) => person.glyph),
          expected,
        );
    }
  }
});

test('a Market purchase during a visit is visible after verification, without changing copies or granting Founder', async () => {
  const asked: string[] = [];
  const pending: ((bought: number[]) => void)[] = [];
  const receipts = (account: string) =>
    new Promise<number[]>((answer) => {
      asked.push(account);
      pending.push(answer);
    });
  const { host, clock } = court(
    {},
    openCourtDoor(COURT_PLACES, () => null, receipts),
  );
  const [here, other] = [await joined(host, 'a', 'one'), await joined(host, 'b', 'two')];
  const choose = (glyph: number) => {
    host.message(here, walkBytes({ glyph }));
    clock.advance(TICK_MS);
    return other.people()[0]?.glyph;
  };
  for (const id of [founderGlyph, 255, 0]) assert.equal(choose(id), 0);
  assert.deepEqual(asked, []);
  for (const id of [3, 4, 3]) assert.equal(choose(id), 0);
  assert.deepEqual(asked, ['one'], 'look up the signed account once, even across pending choices');
  pending.shift()!([3, founderGlyph]);
  await settled();
  clock.advance(TICK_MS);
  assert.equal(other.people()[0]?.glyph, 3);
  assert.equal(choose(founderGlyph), 0);
  assert.equal(choose(4), 0);
  assert.equal(choose(3), 3);
  assert.deepEqual(asked, ['one'], 'no further read during cooldown');
});

test('a failed Market check preserves earlier grants and allows a bounded retry', async () => {
  let reads = 0;
  const receipts = () => (reads++ === 0 ? Promise.reject(Error('down')) : Promise.resolve([5]));
  const signIn = (account: string) => Promise.resolve({ account, slot: 2, glyphs: [founderGlyph, 4] });
  const { host, clock } = hosted(
    signIn,
    openCourtDoor(COURT_PLACES, () => null, receipts),
  );
  const page = await joined(host);
  const wear = (glyph: number) => {
    host.message(page, walkBytes({ glyph }));
    clock.advance(TICK_MS);
    return page.people()[0]?.glyph;
  };
  assert.equal(wear(4), 4);
  assert.equal(reads, 0);
  assert.equal(wear(5), 0);
  await settled();
  assert.equal(wear(founderGlyph), founderGlyph);
  for (let i = 0; i < 305; i++) {
    host.message(page, walkBytes({ glyph: 5 }));
    clock.advance(TICK_MS);
  }
  assert.equal(page.people()[0]?.glyph, 0);
  await settled();
  assert.equal(wear(5), 5);
  assert.equal(wear(4), 4);
  assert.equal(reads, 2);
});

test('the room passes a menu flag through without changing anyone’s level or another player’s status', async () => {
  const { host, clock } = court({ one: { alias: 'Kestrel', haul: { bank: { credits: 435 } } } });
  const [first, second] = [await joined(host, 'a', 'one'), await joined(host, 'b', 'two')];
  host.message(second, walkBytes());
  for (const busy of [false, true, false]) {
    host.message(first, walkBytes({ busy }));
    clock.advance(TICK_MS);
    assert.deepEqual(
      second.people().map((person) => [person.level, person.busy]),
      [
        [3, busy],
        [1, false],
      ],
    );
  }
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

test('a commander wears the title their page says, if the accounts say it is theirs, whatever their level', async () => {
  const paid = (credits: unknown, titles?: unknown) => ({ alias: 'Kestrel', haul: { bank: { credits } }, titles });
  const files = { one: paid(10290, [15, 9]), two: paid(10290, [9]), three: paid(10290), four: paid('all of it', 9) };
  const { host, clock } = court(files);
  const pages = [];
  for (const account of Object.keys(files)) pages.push(await joined(host, account, account));
  // One that is theirs, one that is not, one of a commander who has none, and a file that is none of the accounts'.
  for (const [index, title] of [9, 12, 9, 9].entries()) host.message(pages[index]!, walkBytes({ title }));
  clock.advance(TICK_MS);
  assert.deepEqual(
    pages[0]?.people().map(({ level, title }) => [level, title]),
    [
      [15, 9],
      [15, 0],
      [15, 0],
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
    [null, hangarOf({ pantherSupply: 3, mastiff: 1, mastiffLauncher: 2 })],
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

test('Only valid idle gestures, seated state and moving sprint survive a Court tick', async () => {
  const { host, clock } = court();
  const page = await joined(host, 'a', 'one');
  for (const gesture of [1, 2, 3]) {
    host.message(page, walkBytes({ gesture, gestureAge: 22, sprint: true }));
    clock.advance(TICK_MS);
    const row = page.people()[0]!;
    assert.deepEqual([row.gesture, row.gestureAge, row.sprint], [gesture, 22, undefined]);
  }
  host.message(page, walkBytes({ walking: true, gesture: 2, sprint: true }));
  clock.advance(TICK_MS);
  const row = page.people()[0]!;
  assert.deepEqual([row.gesture, row.gestureAge, row.sprint], [undefined, undefined, true]);
});

test('Court uses verified Union tags for identical callsigns and does not change the account identity', async () => {
  const tags = new Map([
    ['one', 'ALFA'],
    ['two', 'BETA'],
  ]);
  const door = openCourtDoor(
    COURT_PLACES,
    () => null,
    undefined,
    (id) => tags.get(id),
  );
  const file = { alias: 'Aster', tag: 'FAKE' };
  const { host, clock } = court({ one: file, two: file }, door);
  const first = await joined(host, 'a', 'one'),
    second = await joined(host, 'b', 'two');
  host.message(first, walkBytes({ x: 1, z: 2 }));
  host.message(second, walkBytes({ x: 2, z: 2 }));
  clock.advance(TICK_MS);
  assert.deepEqual(
    first.people().map(({ account, name }) => [account, name]),
    [
      ['One', 'Aster [ALFA]'],
      ['Two', 'Aster [BETA]'],
    ],
  );
  tags.delete('two');
  tags.set('one', 'BAD [TAG]');
  clock.advance(TICK_MS);
  assert.deepEqual(
    second.people().map(({ name }) => name),
    ['Aster', 'Aster'],
  );
});
