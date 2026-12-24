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
