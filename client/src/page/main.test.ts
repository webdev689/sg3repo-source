import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { mock, test } from 'node:test';
import { WORDS } from '../platform/words.ts';

// The page as it opens with no opening before the game, on a browser that can run it. Only the file with the page's
// side of the game is under test: it stands in as one that says it plays, and every file of the art is empty.
let [asked, drops] = [0, 0];
registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== './play.ts') return next(specifier, context);
    if (asked++ < drops) throw new TypeError('Failed to fetch dynamically imported module');
    return { url: 'data:text/javascript,export const play=(...given)=>plays(...given)', shortCircuit: true };
  },
});
const plays = mock.fn();
const terminate = mock.fn();
class Thread extends EventTarget {
  readonly terminate = terminate;
}
const line = { style: {}, setAttribute: () => {}, append: () => {}, textContent: '' };
Object.assign(globalThis, {
  plays,
  Worker: Thread,
  window: {},
  location: new URL('https://game.test/?opening=off'),
  history: {},
  document: {
    querySelector: () => ({ transferControlToOffscreen: () => ({}) }),
    createElement: () => line,
    body: { append: () => {} },
  },
  fetch: () => Promise.resolve(new Response('')),
});
Object.defineProperty(navigator, 'gpu', { value: {} });
/** Opens the page on a link that drops its side of the game the first `times` it is asked for. */
async function open(times: number): Promise<void> {
  [asked, drops] = [0, times];
  plays.mock.resetCalls();
  const page: string = `./main.ts?drops=${times}`;
  await import(page);
  await new Promise((settled) => setTimeout(settled, 20));
}

test('a start whose side of the game was dropped as the page opened asks for it again', async () => {
  await open(1);
  assert.equal(asked, 2);
  assert.equal(plays.mock.callCount(), 1);
  assert.equal(terminate.mock.callCount(), 0);
});

test('one dropped a second time says the connection is to be checked', async (t) => {
  t.mock.method(console, 'error', () => {});
  await open(2);
  assert.equal(asked, 2);
  assert.equal(plays.mock.callCount(), 0);
  assert.equal(terminate.mock.callCount(), 1);
  assert.equal(line.textContent, WORDS.notLoaded);
});

test('the first script holds none of the menus, which would hold up the opening while they load', () => {
  const held = new Set<string>();
  const hold = (file: URL): void => {
    if (held.has(file.href)) return;
    held.add(file.href);
    const imports = /^(?:import|export) (?!type )(?:[^;']*? from )?'(\.[^']+)'/gm;
    for (const [, path] of readFileSync(file, 'utf8').matchAll(imports)) hold(new URL(path!, file));
  };
  hold(new URL('main.ts', import.meta.url));
  const menus = [...held].filter((file) => /\/page\/(?:play|host|menu|\w+(?:Panel|Screen|Style))\.ts$/.test(file));
  assert.ok(held.has(new URL('opening.ts', import.meta.url).href));
  assert.deepEqual(menus, []);
});
