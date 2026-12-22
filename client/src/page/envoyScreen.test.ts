// A desk of Sol Court's, run on a stand-in page: the keys it takes while it is open.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { EnvoyMenu } from '../platform/envoys.ts';
import type { Choice } from '../platform/messages.ts';
import { envoyScreen } from './envoyScreen.ts';

/** An element of the stand-in page: each selector finds one of its own, a control in view. */
class Piece extends EventTarget {
  readonly dataset = {};
  readonly style = { setProperty: () => undefined };
  readonly offsetWidth = 10;
  readonly isConnected = true;
  private readonly found = new Map<string, Piece[]>();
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

/** A key pressed with the focus on no control, as a click on empty space leaves it; whether the game heard it too. */
function press(key: string): boolean {
  page.activeElement = page.body;
  const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
  page.dispatchEvent(event);
  return !event.cancelBubble;
}

test("a desk's keys work with the focus on no control, as after a click on empty space, until it is left", () => {
  const chosen: Choice[] = [];
  const screen = envoyScreen(
    (choice) => chosen.push(choice),
    () => undefined,
    () => ({ getItem: () => null, setItem: () => undefined }),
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
