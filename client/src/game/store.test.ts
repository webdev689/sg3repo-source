import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openStore } from './store.ts';

/** A request that settles on the next task, as IndexedDB's do. */
function requestOf<T>(result: () => T, error: DOMException | null = null) {
  const request = {
    result: undefined as T | undefined,
    error,
    onsuccess: null as (() => void) | null,
    onerror: null as (() => void) | null,
    onupgradeneeded: null as (() => void) | null,
  };
  setTimeout(() => {
    if (error) return request.onerror?.();
    request.result = result();
    request.onsuccess?.();
  }, 0);
  return request;
}

/** Just enough of IndexedDB for the store, its tables kept in `disk` across opens; writes fail with `full`. */
function fakeIndexedDb(disk = new Map<string, unknown>(), full = false): IDBFactory {
  const database = {
    transaction: () => {
      const transaction = {
        error: full ? new DOMException('the disk is full', 'QuotaExceededError') : null,
        oncomplete: null as (() => void) | null,
        onabort: null as (() => void) | null,
        objectStore: () => ({
          get: (key: string) => requestOf(() => disk.get(key)),
          put: (value: unknown, key: string) => {
            setTimeout(() => (full ? transaction.onabort?.() : (disk.set(key, value), transaction.oncomplete?.())), 0);
          },
        }),
      };
      return transaction;
    },
  };
  return { open: () => requestOf(() => database) } as unknown as IDBFactory;
}

/** Runs `work` with the console's warnings kept, answering them. */
async function warnings(work: () => Promise<void>): Promise<unknown[][]> {
  const warned: unknown[][] = [];
  const before = console.warn;
  console.warn = (...said: unknown[]) => void warned.push(said);
  try {
    await work();
  } finally {
    console.warn = before;
  }
  return warned;
}

test('what the game keeps is there when it comes back', async () => {
  const disk = new Map<string, unknown>();
  await openStore(fakeIndexedDb(disk)).keep('volume', { music: 0.5 });
  assert.deepEqual(await openStore(fakeIndexedDb(disk)).read('volume'), { music: 0.5 });
  assert.equal(await openStore(fakeIndexedDb(disk)).read('nothing kept'), undefined);
});

test('a browser with no IndexedDB, or one that refuses it, leaves the game playing, its values held until it closes', async () => {
  const refusing = {
    open: () => {
      throw new DOMException('access is denied for this document', 'SecurityError');
    },
  } as unknown as IDBFactory;
  for (const factory of [undefined, refusing]) {
    const warned = await warnings(async () => {
      const store = openStore(factory);
      assert.equal(await store.read('volume'), undefined);
      await store.keep('volume', 0.5);
      await store.keep('speed', 2);
      assert.equal(await store.read('volume'), 0.5);
    });
    assert.equal(warned.length, 1, 'the console says why, once');
  }
});

test('a full disk refuses a write, and the game goes on, the value held until it closes', async () => {
  const warned = await warnings(async () => {
    const store = openStore(fakeIndexedDb(new Map(), true));
    await assert.doesNotReject(store.keep('volume', 0.5));
    assert.equal(await store.read('volume'), 0.5);
  });
  assert.equal(warned.length, 1);
});
