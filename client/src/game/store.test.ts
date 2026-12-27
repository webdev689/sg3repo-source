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

/** Just enough of IndexedDB for the store, its tables kept in `disk` across opens; writes fail with `full`, reads
 *  with `unreadable`. */
function fakeIndexedDb(disk = new Map<string, unknown>(), full = false, unreadable = false): IDBFactory {
  const database = {
    close: () => undefined,
    transaction: () => {
      const transaction = {
        error: full ? new DOMException('the disk is full', 'QuotaExceededError') : null,
        oncomplete: null as (() => void) | null,
        onabort: null as (() => void) | null,
        objectStore: () => ({
          get: (key: string) =>
            requestOf(() => disk.get(key), unreadable ? new DOMException('Internal error', 'UnknownError') : null),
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

test('what another tab keeps is read, over what this one kept before', async () => {
  const disk = new Map<string, unknown>();
  const [first, second] = [openStore(fakeIndexedDb(disk)), openStore(fakeIndexedDb(disk))];
  await first.keep('session', 'old');
  await second.keep('session', 'new');
  assert.equal(await first.read('session'), 'new');
  const kept = first.keep('session', 'newest');
  assert.equal(await first.read('session'), 'newest', 'a value on its way to the disk is read as kept');
  await kept;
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
      assert.equal(store.unread, false, 'a browser that keeps nothing has nothing left unread');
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

test('the store knows a browser that keeps nothing from its first answer, and a full disk from its first write', async () => {
  const stores = [undefined, fakeIndexedDb(new Map(), true), fakeIndexedDb()].map((factory) => openStore(factory));
  const keepsNothing = () => stores.map((store) => store.keepsNothing);
  await warnings(async () => {
    await Promise.all(stores.map((store) => store.read('file')));
    assert.deepEqual(keepsNothing(), [true, false, false]);
    await Promise.all(stores.map((store) => store.keep('file', 1)));
    assert.deepEqual(keepsNothing(), [true, true, false]);
  });
});

/** A database on `disk` whose first `late` reads are never answered, or whose first `late` opens are not. */
function lateIndexedDb(disk: Map<string, unknown>, late: { opens?: number; reads?: number }) {
  let [opens, reads] = [late.opens ?? 0, late.reads ?? 0];
  const database = {
    close: () => undefined,
    transaction: () => {
      const transaction = {
        error: null,
        oncomplete: null as (() => void) | null,
        objectStore: () => ({
          get: (key: string) => (reads-- > 0 ? {} : requestOf(() => disk.get(key))),
          put: (value: unknown, key: string) => setTimeout(() => (disk.set(key, value), transaction.oncomplete?.()), 0),
        }),
      };
      return transaction;
    },
  };
  return { open: () => (opens-- > 0 ? {} : requestOf(() => database)) } as unknown as IDBFactory;
}

test('a database late to open or to answer is asked again, so what an earlier visit kept is not taken for nothing', async () => {
  for (const late of [{ opens: 2 }, { reads: 2 }, { opens: 1, reads: 1 }]) {
    const disk = new Map<string, unknown>([['file', 'kept']]);
    const store = openStore(lateIndexedDb(disk, late), 20);
    assert.equal(await store.read('file'), 'kept');
    assert.equal(store.unread, false);
    await store.keep('file', 'newer');
    assert.equal(disk.get('file'), 'newer', 'and the visit is kept');
  }
});

test('reads asked at once of a late database all come back once it answers', async () => {
  const disk = new Map<string, unknown>([0, 1, 2, 3].map((slot) => [`file${slot}`, slot]));
  const store = openStore(lateIndexedDb(disk, { reads: 5 }), 20);
  assert.deepEqual(await Promise.all([0, 1, 2, 3].map((slot) => store.read(`file${slot}`))), [0, 1, 2, 3]);
});

test('a write the database never finishes holds nothing up: the value is held, and read as kept', async () => {
  const stuck = {
    open: () =>
      requestOf(() => ({
        close: () => undefined,
        transaction: () => ({ objectStore: () => ({ put: () => undefined }) }),
      })),
  } as unknown as IDBFactory;
  const warned = await warnings(async () => {
    const store = openStore(stuck, 5);
    await store.keep('session', 'new');
    assert.equal(await store.read('session'), 'new');
  });
  assert.equal(warned.length, 1);
});

test('a database that never opens, or never answers a read, leaves the game playing, its values held, and says so', async () => {
  const neverOpens = { open: () => ({}) } as unknown as IDBFactory;
  const neverReads = {
    open: () =>
      requestOf(() => ({ close: () => undefined, transaction: () => ({ objectStore: () => ({ get: () => ({}) }) }) })),
  } as unknown as IDBFactory;
  for (const factory of [neverOpens, neverReads]) {
    const warned = await warnings(async () => {
      const store = openStore(factory, 5);
      assert.equal(await store.read('volume'), undefined);
      assert.equal(store.unread, true);
      await store.keep('volume', 0.5);
      assert.equal(await store.read('volume'), 0.5);
    });
    assert.equal(warned.length, 1, 'the console says why, once');
  }
});

test('a read that fails writes nothing over what was kept: the game plays on with what it holds', async () => {
  const disk = new Map<string, unknown>([['session', 'kept']]);
  const warned = await warnings(async () => {
    const store = openStore(fakeIndexedDb(disk, false, true));
    assert.equal(await store.read('session'), undefined);
    await store.keep('session', 'new');
    assert.equal(await store.read('session'), 'new');
  });
  assert.equal(disk.get('session'), 'kept', 'kept for the next visit, whose read may not fail');
  assert.equal(warned.length, 1);
});

/** An open request the test settles: blocked, upgraded with the tables `existing`, or opened, on `database`. */
function openRequest(database: object, existing: string[] = []) {
  const made: string[] = [];
  const result = {
    ...database,
    objectStoreNames: { contains: (name: string) => existing.includes(name) },
    createObjectStore: (name: string) => made.push(name),
  };
  const request = {
    result,
    error: null,
    onsuccess: null as (() => void) | null,
    onerror: null as (() => void) | null,
    onblocked: null as (() => void) | null,
    onupgradeneeded: null as (() => void) | null,
  };
  return { request, made, factory: { open: () => request } as unknown as IDBFactory };
}

test("a database an older build's tab holds open is refused, and the game plays on, its values held", async () => {
  let closed = false;
  const { request, factory } = openRequest({ close: () => (closed = true) });
  const warned = await warnings(async () => {
    const store = openStore(factory);
    const read = store.read('volume');
    request.onblocked?.();
    assert.equal(await read, undefined);
    await store.keep('volume', 0.5);
    assert.equal(await store.read('volume'), 0.5);
  });
  assert.equal(warned.length, 1, 'the console says why, once');
  request.onsuccess?.();
  assert.ok(closed, 'opened at last, once that tab closed, it is let go, so it blocks no newer build in turn');
});

test('a newer build that asks to change the database is let: the store closes it, and opens it afresh at its next use', async () => {
  let opens = 0;
  let closed = 0;
  const database = {
    onversionchange: null as (() => void) | null,
    close: () => closed++,
    transaction: () => ({ objectStore: () => ({ get: () => requestOf(() => undefined) }) }),
  };
  const factory = { open: () => (opens++, requestOf(() => database)) } as unknown as IDBFactory;
  const store = openStore(factory);
  await store.read('volume');
  database.onversionchange?.();
  assert.equal(closed, 1);
  await store.read('volume');
  assert.equal(opens, 2);
});

test('the table is made only where the database lacks it', async () => {
  for (const existing of [[], ['kept']]) {
    const { request, made, factory } = openRequest({}, existing);
    await warnings(async () => {
      const read = openStore(factory).read('volume');
      request.onupgradeneeded?.();
      // Ends the open, so its wait ends too.
      request.onblocked?.();
      await read;
    });
    assert.deepEqual(made, existing.length ? [] : ['kept'], `with ${existing.join() || 'no table'}`);
  }
});

test('a connection the browser closes under the page, saying so or not, is opened afresh: later keeps reach the disk', async () => {
  for (const saying of [true, false]) {
    const disk = new Map<string, unknown>();
    const opened: { closed: boolean; onclose: (() => void) | null }[] = [];
    const factory = {
      open: () =>
        requestOf(() => {
          const database = {
            closed: false,
            onclose: null as (() => void) | null,
            close: () => undefined,
            transaction: () => {
              if (database.closed) throw new DOMException('The database connection is closing.', 'InvalidStateError');
              const transaction = {
                error: null,
                oncomplete: null as (() => void) | null,
                objectStore: () => ({
                  put: (value: unknown, key: string) =>
                    setTimeout(() => (disk.set(key, value), transaction.oncomplete?.()), 0),
                }),
              };
              return transaction;
            },
          };
          opened.push(database);
          return database;
        }),
    } as unknown as IDBFactory;
    await warnings(async () => {
      const store = openStore(factory);
      await store.keep('file', 1);
      const first = opened[0];
      assert.ok(first);
      first.closed = true;
      if (saying) first.onclose?.();
      await store.keep('file', 2);
      assert.equal(disk.get('file'), saying ? 2 : 1, 'unsaid, the keep that finds the connection closed is held');
      assert.equal(store.keepsNothing, !saying);
      await store.keep('file', 3);
      assert.equal(store.keepsNothing, false, 'a write that reached the disk ends what one refused had said');
    });
    assert.equal(disk.get('file'), 3);
  }
});
