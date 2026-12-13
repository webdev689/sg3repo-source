// What the game keeps between visits, in the browser's IndexedDB, which the game's thread reaches itself: a save
// needs no page alive to carry it. A browser that keeps nothing (a private window, storage turned off, a full disk)
// leaves the game playing: what it keeps is held here until the page closes, and the console says why once.
import type { Store } from '../platform/platform.ts';

/** The database, its version, and its one table of values by key. */
const DATABASE = 'stargrim';
const VERSION = 1;
const TABLE = 'kept';

/** What a request comes to, or why it failed. */
function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((done, failed) => {
    request.onsuccess = () => done(request.result);
    request.onerror = () => failed(request.error ?? new Error('the request failed'));
  });
}

/** Whether a write was kept: a full disk fails the whole transaction, not the request in it. */
function written(transaction: IDBTransaction): Promise<void> {
  return new Promise((done, failed) => {
    transaction.oncomplete = () => done();
    transaction.onabort = () => failed(transaction.error ?? new Error('the write was dropped'));
  });
}

/** The database, opened. Refused while a tab of an older build holds it open: that tab may stay open for days, and
 *  the game must not wait on it. One opened after the refusal, once that tab closed, is let go at once. */
async function opened(factory: IDBFactory | undefined): Promise<IDBDatabase> {
  if (!factory) throw new Error('this browser has no IndexedDB');
  const request = factory.open(DATABASE, VERSION);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains(TABLE)) request.result.createObjectStore(TABLE);
  };
  const blocked = new Promise<never>((_opened, failed) => {
    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      failed(new Error('a tab of an older build of the game holds the database open'));
    };
  });
  return Promise.race([settled(request), blocked]);
}

/** The game's store over `factory` (the thread's `indexedDB`), opened at its first use. */
export function openStore(factory: IDBFactory | undefined): Store {
  const held = new Map<string, unknown>();
  let database: Promise<IDBDatabase | null> | null = null;
  let told = false;
  const refused = (error: unknown): null => {
    if (!told)
      console.warn('The browser keeps nothing, so the game keeps its values only until the page closes:', error);
    told = true;
    return null;
  };
  // A newer build in another tab asks to change the database: it is let go, so that tab is not blocked in turn, and
  // opened afresh at its next use, which this older build is refused, so it plays on with what it holds.
  const letGo = (reachedDatabase: IDBDatabase): IDBDatabase => {
    reachedDatabase.onversionchange = () => {
      reachedDatabase.close();
      database = null;
    };
    return reachedDatabase;
  };
  const reached = (): Promise<IDBDatabase | null> => (database ??= opened(factory).then(letGo, refused));
  return {
    async read(key) {
      if (held.has(key)) return held.get(key);
      const reachedDatabase = await reached();
      if (!reachedDatabase) return undefined;
      try {
        return await settled<unknown>(reachedDatabase.transaction(TABLE).objectStore(TABLE).get(key));
      } catch (error) {
        refused(error);
        return undefined;
      }
    },
    async keep(key, value) {
      held.set(key, value);
      const reachedDatabase = await reached();
      if (!reachedDatabase) return;
      try {
        const transaction = reachedDatabase.transaction(TABLE, 'readwrite');
        transaction.objectStore(TABLE).put(value, key);
        await written(transaction);
      } catch (error) {
        refused(error);
      }
    },
  };
}
