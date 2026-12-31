import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Lockable, PointerLock, takeLock } from './pointerLock.ts';

/** A page whose lock is granted or refused as `grants` says, the lock it holds, and what was asked of it. */
function pageWith(grants: boolean) {
  const asked: string[] = [];
  const page = {
    pointerLockElement: null as Element | null,
    exitPointerLock() {
      asked.push('exit');
      page.pointerLockElement = null;
    },
  };
  const canvas = {
    requestPointerLock: () => {
      asked.push('request');
      return grants ? Promise.resolve() : Promise.reject(new DOMException('no press', 'NotAllowedError'));
    },
  } as unknown as Element & Lockable;
  const grant = () => (page.pointerLockElement = canvas);
  return { asked, page, canvas, grant };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A page as a browser runs it: what is asked of the lock is done later, at `tell`, each change told to `lock`. The
 *  lock goes at `escape` as at the player's own Escape. The first `refusals` asks are refused. */
function browser(refusals = 0) {
  const asked: string[] = [];
  const due: (() => void)[] = [];
  const page = {
    pointerLockElement: null as Element | null,
    exitPointerLock() {
      asked.push('exit');
      due.push(() => (page.pointerLockElement = null));
    },
  };
  const canvas = {
    requestPointerLock: () => {
      asked.push('request');
      if (refusals-- > 0) return Promise.reject(new DOMException('too soon', 'SecurityError'));
      due.push(() => (page.pointerLockElement = canvas));
      return Promise.resolve();
    },
  } as unknown as Element & Lockable;
  const { keys, press } = keysOf();
  const lock = new PointerLock(canvas, page, keys);
  const tell = async () => {
    await settled();
    for (let change = due.shift(); change; change = due.shift()) {
      change();
      lock.changed();
      await settled();
    }
  };
  const escape = () => {
    page.pointerLockElement = null;
    return lock.changed();
  };
  return { asked, lock, press, tell, escape };
}

/** The page's window, where its keys and presses are heard: `press(type, key)` sends one. */
function keysOf() {
  const keys = new EventTarget();
  const press = (type: string, key?: string) => keys.dispatchEvent(Object.assign(new Event(type), { key }));
  return { keys, press };
}

test("the lock is asked for with the mouse's own moves, and plain from a browser that cannot give them", async () => {
  const asked: (PointerLockOptions | undefined)[] = [];
  const browser = (raw: boolean): Lockable => ({
    requestPointerLock: (options?: PointerLockOptions) => {
      asked.push(options);
      return options?.unadjustedMovement && !raw
        ? Promise.reject(new DOMException('no raw moves', 'NotSupportedError'))
        : Promise.resolve();
    },
  });
  await takeLock(browser(true));
  assert.deepEqual(asked, [{ unadjustedMovement: true }]);
  asked.length = 0;
  await takeLock(browser(false));
  assert.deepEqual(asked, [{ unadjustedMovement: true }, undefined]);
  asked.length = 0;
  await takeLock(browser(false));
  assert.deepEqual(asked, [undefined], 'once refused, the plain lock is asked for first');
  const refusing: Lockable = {
    requestPointerLock: () => Promise.reject(new DOMException('no press', 'NotAllowedError')),
  };
  await assert.rejects(takeLock(refusing), { name: 'NotAllowedError' }, 'a lock refused is not asked for again');
  const older: Lockable = { requestPointerLock: () => undefined };
  await assert.doesNotReject(takeLock(older), 'a browser that answers with nothing is taken at its word');
});

test('a lock granted after the game let go of it is let go at once', async () => {
  const { asked, page, canvas, grant } = pageWith(true);
  const lock = new PointerLock(canvas, page, new EventTarget());
  lock.want(true);
  lock.want(false);
  await settled();
  grant();
  assert.equal(lock.changed(), false);
  assert.deepEqual(asked, ['request', 'exit']);
  assert.equal(page.pointerLockElement, null);
});

test('a refused lock is asked for again at the next key but Escape, while the game wants it', async () => {
  // Chrome refuses one for 1.25 s after the player's own Escape, and until a press.
  const { asked, page, canvas } = pageWith(false);
  const { keys, press } = keysOf();
  const lock = new PointerLock(canvas, page, keys);
  lock.want(true);
  await settled();
  assert.deepEqual(asked, ['request']);
  assert.equal(lock.held, false);
  press('mousedown');
  press('keyup', 'w');
  await settled();
  assert.deepEqual(asked, ['request'], 'a press is the game’s to ask at');
  press('keydown', 'w');
  await settled();
  assert.deepEqual(asked, ['request', 'request']);
  lock.want(false);
  press('keydown', 'w');
  await settled();
  assert.deepEqual(asked, ['request', 'request'], 'none is asked for once a screen is open');
});

test('a lock the game asks for while Escape is down is taken only as it comes up, so its coming up keeps it', async () => {
  // Chrome lets go of a lock taken while Escape is down as the key comes up: the Escape that shut a screen would
  // leave the pointer free.
  const { asked, page, canvas, grant } = pageWith(true);
  const { keys, press } = keysOf();
  const lock = new PointerLock(canvas, page, keys);
  press('keydown', 'Escape');
  lock.want(true);
  press('keydown', 'Escape');
  press('keyup', 'Shift');
  await settled();
  assert.deepEqual(asked, [], 'held back while Escape is down, a repeat or another key let go among it');
  press('keyup', 'Escape');
  await settled();
  assert.deepEqual(asked, ['request'], 'taken as it comes up');
  grant();
  lock.want(false);
  press('keydown', 'Escape');
  lock.want(true);
  lock.want(false);
  press('keyup', 'Escape');
  await settled();
  assert.deepEqual(asked, ['request', 'exit'], 'one the game let go of before Escape came up is not taken');
});

test("a hold on the lock goes with any other key or button, and with the page's keys lost, taking none then", async () => {
  const { asked, page, canvas } = pageWith(true);
  const { keys, press } = keysOf();
  const lock = new PointerLock(canvas, page, keys);
  for (const [type, key] of [
    ['keydown', 'w'],
    ['mousedown', undefined],
  ] as const) {
    press('keydown', 'Escape');
    lock.want(true);
    press(type, key);
    await settled();
    lock.want(false);
  }
  assert.deepEqual(asked, ['request', 'request'], 'taken at the next key or button, its Escape never heard coming up');
  press('keydown', 'Escape');
  lock.want(true);
  press('blur');
  await settled();
  assert.deepEqual(asked, ['request', 'request'], 'none taken as the page loses its keys');
  lock.want(true);
  await settled();
  assert.equal(asked.length, 3, 'and none held back after');
});

test('the focus leaving a button or a field as its screen shuts keeps the hold: Escape is still down', async () => {
  // The window hears the blur of everything in it. Taken for its own, every panel shut by Escape lost the pointer.
  const { asked, page, canvas } = pageWith(true);
  const { keys, press } = keysOf();
  const lock = new PointerLock(canvas, page, keys);
  press('keydown', 'Escape');
  keys.dispatchEvent(Object.defineProperty(new Event('blur'), 'target', { value: new EventTarget() }));
  lock.want(true);
  await settled();
  assert.deepEqual(asked, [], 'none is taken while Escape is down');
  press('keyup', 'Escape');
  await settled();
  assert.deepEqual(asked, ['request'], 'and it is as the key comes up');
});

test('a lock the player let go of is not asked for again, until the game asks', async () => {
  const { asked, page, canvas, grant } = pageWith(true);
  const { keys, press } = keysOf();
  const lock = new PointerLock(canvas, page, keys);
  lock.want(true);
  await settled();
  grant();
  assert.equal(lock.changed(), true);
  press('keydown', 'Escape');
  page.pointerLockElement = null;
  assert.equal(lock.changed(), false, 'the browser let it go at the Escape');
  press('keyup', 'Escape');
  await settled();
  assert.deepEqual(asked, ['request'], 'not taken back as the Escape comes up');
  lock.want(true);
  await settled();
  assert.deepEqual(asked, ['request', 'request']);
});

test('a screen shut before the browser says the lock went has it back, however late that is said', async () => {
  // Opening the pack holds the page up for up to half a second, long enough to shut it again.
  const { asked, lock, tell } = browser();
  lock.want(true);
  await tell();
  assert.equal(lock.held, true);
  lock.want(false);
  lock.want(true);
  lock.want(true);
  await tell();
  assert.equal(lock.held, true, 'the page’s own letting go is not read as the player’s');
  assert.deepEqual(asked, ['request', 'exit', 'request'], 'asked for once more, as the lock is gone');
  lock.want(false);
  lock.want(true);
  lock.want(false);
  await tell();
  assert.equal(lock.held, false, 'and a screen opened again keeps the pointer');
});

test('a lock refused so soon after the player’s own Escape is asked for again, with nothing pressed', async (context) => {
  const { asked, lock, tell, escape } = browser(0);
  lock.want(true);
  await tell();
  escape();
  const late = browser(3);
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const pass = async (span: number) => {
    context.mock.timers.tick(span);
    for (let i = 0; i < 9; i++) await Promise.resolve();
  };
  late.lock.want(true);
  for (let i = 0; i < 9; i++) await Promise.resolve();
  assert.deepEqual(late.asked, ['request']);
  await pass(250);
  await pass(250);
  await pass(250);
  assert.equal(late.asked.length, 4, 'until the browser gives it');
  await pass(5000);
  assert.equal(late.asked.length, 4, 'and no more after');
  const never = browser(99);
  never.lock.want(true);
  for (let i = 0; i < 40; i++) await pass(250);
  const asks = never.asked.length;
  assert.ok(asks > 6 && asks < 12, 'a browser that waits for a press is asked for 2 s, then at the next key');
  never.lock.want(false);
  await pass(5000);
  assert.equal(never.asked.length, asks);
  assert.equal(asked.length, 1, 'the player’s own letting go asks for nothing');
});

test('a hold on the lock, chat’s, gives the pointer back to a view that wants it as it ends', async () => {
  const { asked, lock, tell, escape } = browser();
  lock.want(true);
  await tell();
  lock.hold(true);
  await tell();
  assert.equal(lock.held, false);
  lock.hold(false);
  await tell();
  assert.equal(lock.held, true);
  // A screen shuts under the open chat: its asking is kept until chat closes.
  lock.want(false);
  await tell();
  lock.hold(true);
  lock.want(true);
  await tell();
  assert.equal(lock.held, false, 'none is taken under chat');
  lock.hold(false);
  await tell();
  assert.equal(lock.held, true);
  escape();
  asked.length = 0;
  lock.hold(true);
  lock.hold(false);
  await tell();
  assert.deepEqual(asked, [], 'a pointer the player let go of stays theirs');
});
