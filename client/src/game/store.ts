// What the game keeps between visits, in the browser's IndexedDB, which the game's thread reaches itself: a save
// needs no page alive to carry it. A browser that keeps nothing (a private window, storage turned off, a full disk,
// a database that does not answer) leaves the game playing: what it keeps is held here until the page closes, and the
// console says why once.
import type { Store } from '../platform/platform.ts';

/** The database, its version, and its one table of values by key. */
const DATABASE = 'stargrim';
const VERSION = 1;
const TABLE = 'kept';
/** How long the database may take to open, or to answer a read, milliseconds, before the game plays on without it: a
 *  slow disk or a browser's fault must not hold the player's sign-in up for good. */
export const STORE_PATIENCE_MS = 3000;

/** What `pending` comes to, or a failure saying `why` once `patienceMs` pass first. */
function inTime<T>(pending: Promise<T>, patienceMs: number, why: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_done, failed) => (timer = setTimeout(() => failed(new Error(why)), patienceMs)));
  return Promise.race([pending, late]).finally(() => clearTimeout(timer));
}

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
 *  the game must not wait on it; refused too once `patienceMs` pass. One opened after the refusal is let go at once. */
async function opened(factory: IDBFactory | undefined, patienceMs: number): Promise<IDBDatabase> {
  if (!factory) throw new Error('this browser has no IndexedDB');
  const request = factory.open(DATABASE, VERSION);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains(TABLE)) request.result.createObjectStore(TABLE);
  };
  const blocked = new Promise<never>((_opened, failed) => {
    request.onblocked = () => failed(new Error('a tab of an older build of the game holds the database open'));
  });
  const opening = inTime(Promise.race([settled(request), blocked]), patienceMs, 'the database did not open in time');
  return opening.catch((error: unknown) => {
    request.onsuccess = () => request.result.close();
    throw error;
  });
}

/** The game's store over `factory` (the thread's `indexedDB`), opened at its first use, each open and read given
 *  `patienceMs`. */
export function openStore(factory: IDBFactory | undefined, patienceMs = STORE_PATIENCE_MS): Store {
  const held = new Map<string, unknown>();
  // The keys whose last value has not reached the disk. Any other is read from the disk, where another tab may have
  // kept a newer one.
  const unwritten = new Set<string>();
  let database: Promise<IDBDatabase | null> | null = null;
  let told = false;
  const refused = (error: unknown): null => {
    if (!told)
      console.warn('The browser keeps nothing, so the game keeps its values only until the page closes:', error);
    told = true;
    return null;
  };
  // A read that failed or did not answer is not taken for nothing kept: the database is let go for the visit, so what
  // it keeps (a guest's only way back) is never written over by what this visit makes in its place.
  const unread = (error: unknown): void => {
    void database?.then((reachedDatabase) => reachedDatabase?.close());
    database = Promise.resolve(refused(error));
  };
  // A newer build in another tab asks to change the database: it is let go, so that tab is not blocked in turn, and
  // opened afresh at its next use, which this older build is refused, so it plays on with what it holds. One the
  // browser closes under the page (an app sent to the background, the site's data cleared) is opened afresh too,
  // unless a read that failed let it go for the visit.
  const letGo = (reachedDatabase: IDBDatabase): IDBDatabase => {
    const opening = database;
    reachedDatabase.onversionchange = () => {
      reachedDatabase.close();
      database = null;
    };
    reachedDatabase.onclose = () => {
      if (database === opening) database = null;
    };
    return reachedDatabase;
  };
  const reached = (): Promise<IDBDatabase | null> => (database ??= opened(factory, patienceMs).then(letGo, refused));
  return {
    async read(key) {
      const reachedDatabase = unwritten.has(key) ? null : await reached();
      if (!reachedDatabase) return held.get(key);
      try {
        const asked = settled<unknown>(reachedDatabase.transaction(TABLE).objectStore(TABLE).get(key));
        return await inTime(asked, patienceMs, 'the database did not answer a read in time');
      } catch (error) {
        unread(error);
        return held.get(key);
      }
    },
    async keep(key, value) {
      held.set(key, value);
      unwritten.add(key);
      const opening = reached();
      const reachedDatabase = await opening;
      if (!reachedDatabase) return;
      try {
        const transaction = reachedDatabase.transaction(TABLE, 'readwrite');
        transaction.objectStore(TABLE).put(value, key);
        await written(transaction);
        if (held.get(key) === value) unwritten.delete(key);
      } catch (error) {
        // A connection the browser closed without saying so is opened afresh at the next keep.
        if (error instanceof DOMException && error.name === 'InvalidStateError' && database === opening)
          database = null;
        refused(error);
      }
    },
  };
}
