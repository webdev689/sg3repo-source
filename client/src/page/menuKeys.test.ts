import assert from 'node:assert/strict';
import { test } from 'node:test';
import { menuPad, PadEdges, type Panel, recordKeys, stopFrom, tabFrom } from './menuKeys.ts';

test('Up and Down wrap round the stops and, from none, reach the end they point to; Left and Right reach the first', () => {
  assert.equal(stopFrom(2, 1, 3, false), 0);
  assert.equal(stopFrom(0, -1, 3, false), 2);
  assert.equal(stopFrom(-1, -1, 3, false), 2);
  assert.equal(stopFrom(-1, 1, 3, false), 0);
  assert.equal(stopFrom(-1, -1, 3, true), 0);
  assert.equal(stopFrom(1, 1, 3, true), 2);
});

test('Tab stays inside the menu: past either end it goes round, and between the ends the browser moves it', () => {
  assert.equal(tabFrom(3, 4, false), 0);
  assert.equal(tabFrom(0, 4, true), 3);
  assert.equal(tabFrom(-1, 4, false), 0);
  assert.equal(tabFrom(-1, 4, true), 3);
  assert.equal(tabFrom(1, 4, false), null);
  assert.equal(tabFrom(1, 4, true), null);
});

const pad = (pressed: readonly number[]) => ({
  connected: true,
  buttons: Array.from({ length: 17 }, (_unused, i) => ({ pressed: pressed.includes(i) }) as GamepadButton),
});

test('a pad button is heard the frame it goes down, never while held, and no pad connected is none', () => {
  const edges = new PadEdges();
  assert.equal(edges.read([null, { ...pad([0]), connected: false }]), null);
  const first = edges.read([null, pad([0])]);
  assert.equal(first?.(0), true);
  assert.equal(first?.(1), false);
  assert.equal(edges.read([pad([0])])?.(0), false, 'held');
  edges.read([pad([])]);
  assert.equal(edges.read([pad([0])])?.(0), true, 'pressed again');
});

/** A menu open on `route`, its tab `tab`, that notes what its keys and pad do to it. */
function menuOn(route: string, tab = 0) {
  const done: string[] = [];
  const attributes = new Set<string>();
  const volume = { value: '0.78', type: 'range' };
  const panel = {
    ownerDocument: { activeElement: null },
    setAttribute: (name: string) => attributes.add(name),
    querySelector: () => volume,
    querySelectorAll: () => [],
  } as unknown as HTMLElement;
  const menu: Panel = {
    panel,
    route,
    pauseTab: tab,
    pauseSelect: (index) => done.push(`tab ${index}`),
    back: () => done.push('back'),
    resume: () => done.push('resume'),
    changed: (control) => done.push(`changed ${control.value}`),
  };
  return { menu, done, attributes, volume };
}

test("a pad's B and Start go back, and LB and RB turn only the pause menu's tabs, showing the focus as a pad's", () => {
  for (const button of [1, 9]) {
    const { menu, done } = menuOn('create');
    menuPad(menu, (asked) => asked === button);
    assert.deepEqual(done, ['back']);
  }
  const paused = menuOn('paused', 2);
  menuPad(paused.menu, (asked) => asked === 4);
  menuPad(paused.menu, (asked) => asked === 5);
  assert.deepEqual(paused.done, ['tab 1', 'tab 3']);
  assert.ok(paused.attributes.has('data-pad'));
  const history = menuOn('history');
  menuPad(history.menu, (asked) => asked === 5);
  assert.deepEqual(history.done, []);
  assert.ok(!history.attributes.has('data-pad'));
});

/** A key pressed in the menu, and whether it was kept from the page. */
function press(menu: Panel, key: string, more: Record<string, unknown> = {}) {
  let kept = false;
  const event = {
    key,
    target: { getAttribute: () => null },
    preventDefault: () => (kept = true),
    stopPropagation: () => {},
    ...more,
  } as unknown as KeyboardEvent;
  recordKeys(menu, event);
  return kept;
}

test('in the pause menu, Q and E turn the tabs, M mutes and restores, Escape, I and P resume, each once a press', () => {
  const { menu, done, volume } = menuOn('paused', 1);
  assert.ok(press(menu, 'q'));
  press(menu, 'E');
  press(menu, 'e', { repeat: true });
  press(menu, 'm');
  assert.equal(volume.value, '0');
  press(menu, 'M');
  assert.equal(volume.value, '0.78');
  press(menu, 'Escape');
  press(menu, 'p');
  press(menu, 'i');
  assert.deepEqual(done, ['tab 0', 'tab 2', 'changed 0', 'changed 0.78', 'resume', 'resume', 'resume']);
});

test('Home and End reach the first and last tab from a tab; a chord with Ctrl is left to the browser', () => {
  const { menu, done } = menuOn('paused', 2);
  const tab = { getAttribute: (name: string) => (name === 'role' ? 'tab' : null) };
  press(menu, 'Home', { target: tab });
  press(menu, 'End', { target: tab });
  assert.equal(press(menu, 'q', { ctrlKey: true }), false);
  assert.deepEqual(done, ['tab 0', 'tab 3']);
});

test('Escape goes back from the history and the erasing, and does nothing in the other menus', () => {
  for (const [route, heard] of [
    ['history', ['back']],
    ['clear', ['back']],
    ['create', []],
    ['defeat', []],
  ] as const) {
    const { menu, done } = menuOn(route);
    press(menu, 'Escape');
    assert.deepEqual(done, heard, route);
  }
});

test("Left and Right, keys or pad, step the desktop app's choice through its options and stop at either end", () => {
  const { menu } = menuOn('paused');
  const heard: number[] = [];
  const choice = {
    tagName: 'SELECT',
    selectedIndex: 0,
    options: { length: 3 },
    offsetWidth: 1,
    offsetHeight: 1,
    tabIndex: 0,
    getAttribute: () => null,
    hasAttribute: () => false,
    closest: () => null,
    dispatchEvent: (event: Event) => (heard.push(choice.selectedIndex), event.type === 'change'),
  };
  Object.assign(menu.panel, { ownerDocument: { activeElement: choice }, querySelectorAll: () => [choice] });
  press(menu, 'ArrowRight', { target: choice });
  menuPad(menu, (button) => button === 15);
  menuPad(menu, (button) => button === 15);
  press(menu, 'ArrowLeft', { target: choice });
  assert.deepEqual(heard, [1, 2, 1]);
});
