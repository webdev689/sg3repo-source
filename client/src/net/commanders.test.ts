import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedGame } from '../../../shared/rooms/roomNames.ts';
import type { Store } from '../platform/platform.ts';
import { AccountLink, SignInDown } from './accounts.ts';
import { aloneCommanders, onlineCommanders } from './commanders.ts';

function memoryStore(): Store & { kept: Map<string, unknown> } {
  const kept = new Map<string, unknown>();
  return {
    kept,
    read: (key) => Promise.resolve(kept.get(key)),
    keep: (key, value) => Promise.resolve(void kept.set(key, value)),
  };
}

/** The game's commanders over accounts that keep `files` for the one named `username`. */
function online(username: string | null, files: (string | null)[]) {
  const store = memoryStore();
  const token = 'a'.repeat(64);
  const ask = ((url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === '/v1/guest') return Promise.resolve(Response.json({ token, account: 'id' }));
    if (path === '/v1/commanders/delete') files[(JSON.parse(init?.body as string) as { slot: number }).slot] = null;
    return Promise.resolve(Response.json({ account: { id: username ?? 'guest', username }, files }));
  }) as typeof fetch;
  return { store, commanders: onlineCommanders(new AccountLink('https://accounts.test', store, ask), store) };
}

test("online, the four slots are the account's, the one last played chosen, and a delete takes only its own", async () => {
  const { store, commanders } = online('Mariner', ['{"alias":"Mariner"}', '{"alias":"Mariner"}', null, null]);
  assert.equal((await commanders.list()).last, 0);
  commanders.play(1);
  assert.equal(commanders.slot, 1);
  assert.deepEqual(await commanders.list(), {
    username: 'Mariner',
    discord: false,
    files: ['{"alias":"Mariner"}', '{"alias":"Mariner"}', null, null],
    last: 1,
  });
  assert.deepEqual((await commanders.remove(0)).files, [null, '{"alias":"Mariner"}', null, null]);
  // Another account in the same browser has its own four, and its own last played.
  const other = online(null, [null, null, null, null]);
  for (const [key, value] of store.kept) other.store.kept.set(key, value);
  assert.deepEqual(await other.commanders.list(), {
    username: null,
    discord: false,
    files: [null, null, null, null],
    last: 0,
  });
});

test('online, accounts that do not answer list nothing, and delete nothing', async () => {
  const store = memoryStore();
  const link = new AccountLink('https://accounts.test', store, () =>
    Promise.resolve(new Response(null, { status: 503 })),
  );
  const commanders = onlineCommanders(link, store);
  await assert.rejects(commanders.list(), SignInDown);
  await assert.rejects(commanders.remove(0), SignInDown);
});

test('alone, the store keeps the four, a commander from before the slots in the first, and a delete takes only its own', async () => {
  const store = memoryStore();
  store.kept.set('hollow-orbit.3', '{"alias":"Kestrel"}');
  store.kept.set(savedGame(3), '{"alias":"Orion"}');
  const commanders = aloneCommanders(store);
  assert.deepEqual(await commanders.list(), {
    username: null,
    discord: false,
    files: ['{"alias":"Kestrel"}', null, null, '{"alias":"Orion"}'],
    last: 0,
  });
  commanders.play(3);
  assert.equal((await aloneCommanders(store).list()).last, 3, 'the slot last played is chosen first next time');
  assert.deepEqual((await commanders.remove(0)).files, [null, null, null, '{"alias":"Orion"}']);
});

test('online commander grants are separate per slot and reject a Founder ID in a Market receipt', async () => {
  const store = memoryStore();
  const ask = ((url: string) =>
    Promise.resolve(
      Response.json(
        new URL(url).pathname === '/v1/guest'
          ? { token: 'c'.repeat(64) }
          : {
              account: { id: 'guest' },
              files: [null, null, null, null],
              founder: true,
              purchases: [[6, 16, 3, 6], ['15', -2, null], [8], 7],
            },
      ),
    )) as typeof fetch;
  const files = await onlineCommanders(new AccountLink('https://accounts.test', store, ask), store).list();
  assert.deepEqual(files.purchases, [[6, 3], [], [8], []]);
  assert.equal(files.founder, true);
});
