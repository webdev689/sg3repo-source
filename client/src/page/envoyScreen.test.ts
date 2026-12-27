// A desk of Sol Court's, run on a stand-in page: the keys it takes while it is open.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { EnvoyMenu } from '../platform/envoys.ts';
import type { Choice } from '../platform/messages.ts';
import type { CrewBook } from './crewBook.ts';
import { envoyScreen } from './envoyScreen.ts';

/** An element of the stand-in page: each selector finds one of its own, a control in view. */
class Piece extends EventTarget {
  readonly dataset = {};
  readonly style = { setProperty: () => undefined };
  readonly offsetWidth = 10;
  readonly isConnected = true;
  private readonly found = new Map<string, Piece[]>();
  innerHTML = '';
  textContent = '';
  setAttribute = () => undefined;
  toggleAttribute = () => undefined;
  readonly within: Piece[] = [];
  append = (piece: Piece) => void this.within.push(piece);
  remove = () => undefined;
  scrollIntoView = () => undefined;
  contains = () => false;
  getContext = () => null;
  focus = () => void (page.activeElement = this);
  querySelectorAll(selector: string): Piece[] {
    const count = selector.startsWith('button:enabled') ? 3 : selector === '.evTile' ? 6 : 1;
    if (!this.found.has(selector))
      this.found.set(
        selector,
        Array.from({ length: count }, () => new Piece()),
      );
    return this.found.get(selector)!;
  }
  querySelector = (selector: string) => (selector === 'dialog[open]' ? null : this.querySelectorAll(selector)[0]!);
}

class Page extends EventTarget {
  readonly body = new Piece();
  activeElement: Piece = this.body;
  readonly createElement = () => new Piece();
  readonly getElementById = () => this.body;
}

let page = new Page();
const names = ['document', 'window', 'HTMLElement', 'HTMLButtonElement'] as const;
const kept = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
beforeEach(() => {
  page = new Page();
  const window = Object.assign(new EventTarget(), { setInterval: () => 0, setTimeout: () => 0 });
  const made = { document: page, window, HTMLElement: Piece, HTMLButtonElement: Piece };
  for (const name of names) Object.defineProperty(globalThis, name, { configurable: true, value: made[name] });
});
afterEach(() => {
  for (const [name, was] of kept)
    if (was) Object.defineProperty(globalThis, name, was);
    else delete (globalThis as Record<string, unknown>)[name];
});

const desk: EnvoyMenu = {
  index: 0,
  name: 'Kade',
  commander: 'Rook',
  lines: ['We need a medic.'],
  localCrew: false,
  steady: true,
};

/** The book of a commander with no crew yet. */
const blank: CrewBook = {
  open: () => ({ getItem: () => null, setItem: () => assert.fail('a desk writes no crew itself') }),
  ask: () => Promise.resolve(),
  watch: () => () => undefined,
  now: () => 0,
};

/** A key pressed with the focus on no control, as a click on empty space leaves it; whether the game heard it too. */
function press(key: string): boolean {
  page.activeElement = page.body;
  const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
  page.dispatchEvent(event);
  return !event.cancelBubble;
}

test('retired or unknown counters cannot open a desk or take the game’s controls', () => {
  const screen = envoyScreen(
    () => assert.fail('no action'),
    () => assert.fail('no menu'),
    () => assert.fail('no access to the crew'),
  );
  for (const id of ['armory', 'constructor']) {
    screen.show({ ...desk, market: { id } } as EnvoyMenu);
    assert.equal(page.body.within.length, 0);
    assert.equal(press('Escape'), true);
  }
});

test("a desk's keys work with the focus on no control, as after a click on empty space, until it is left", () => {
  const chosen: Choice[] = [];
  const screen = envoyScreen(
    (choice) => chosen.push(choice),
    () => undefined,
    () => blank,
  );
  screen.show(desk);
  const controls = page.body.within[0]!.querySelectorAll('button:enabled:not([tabindex="-1"])');
  for (const [key, reached] of [
    ['Tab', 0],
    ['ArrowDown', 0],
    ['ArrowUp', 2],
  ] as const) {
    assert.equal(press(key), false, `the game does not hear ${key}`);
    assert.equal(controls.indexOf(page.activeElement), reached, key);
  }
  assert.equal(press('Escape'), false);
  assert.deepEqual(chosen, [{ kind: 'envoy', action: 'leave' }]);
  screen.show(null);
  assert.equal(press('Escape'), true, 'the game has its keys back');
  assert.equal(chosen.length, 1);
});

test('a desk opened before the accounts said the crew waits for it, then shows it, and says why where it cannot', async () => {
  let crew: CrewBook['open'] = () => assert.fail('not said yet');
  let answer = { done: () => undefined as void, failed: (_why: Error) => undefined as void };
  const updates = new Set<() => void>();
  const book: CrewBook = {
    open: () => crew(),
    ask: () => new Promise((done, failed) => (answer = { done, failed })),
    watch: (update) => {
      updates.add(update);
      return () => updates.delete(update);
    },
    // By the crew's own clock the day has an hour and a half left, whatever this device says.
    now: () => 22.5 * 3_600_000,
  };
  const screen = envoyScreen(
    () => undefined,
    () => undefined,
    () => book,
  );
  screen.show(desk);
  const listing = () => page.body.within[0]!.querySelector('#evBoard')!.innerHTML;
  assert.match(listing(), /Checking the crew records/);
  answer.failed(Error('down'));
  await new Promise(setImmediate);
  assert.match(listing(), /evRetry/);
  crew = blank.open;
  for (const update of updates) update();
  assert.match(listing(), /class="evTile"/);
  assert.equal(page.body.within[0]!.querySelector('time')!.textContent, '01:30:00');
  screen.show(null);
  assert.equal(updates.size, 0, 'a desk left no longer follows the crew');
});
