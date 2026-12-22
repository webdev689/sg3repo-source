import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToGame } from '../platform/messages.ts';
import { FoundryPanel } from './commanderScreen.ts';
import { menuPad, PadEdges, type Panel, recordKeys } from './menuKeys.ts';

// The page renders in DOM order. The browser reports its layout after CSS places the controls.
function briefing() {
  const clicked: string[] = [];
  const document = { activeElement: null as HTMLElement | null };
  const nodes: HTMLElement[] = [];
  const copy = { clientHeight: 100, scrollHeight: 100, scrollTop: 0 };
  let selected = 'weapons';
  let padFocus = false;
  const panel = {
    ownerDocument: document,
    setAttribute: (name: string) => (padFocus = name === 'data-pad'),
    contains: (node: HTMLElement) => nodes.includes(node),
    querySelectorAll: () => nodes,
    querySelector: (key: string) =>
      key === '.foCopy' ? copy : key === '[data-fo="close"]' ? nodes.find((node) => node.dataset.fo === 'close') : null,
  } as unknown as HTMLElement;
  const menu: Panel = {
    panel,
    route: 'foundry',
    pauseTab: 0,
    firstPauseTab: 0,
    pauseSelect: () => assert.fail('reached pause'),
    resume: () => assert.fail('resumed'),
    changed: () => assert.fail('changed settings'),
    back: () => clicked.push('dismiss'),
  };
  function button(control: string, x: number, y: number, hidden = false) {
    const node = {
      dataset: { fo: control },
      isConnected: true,
      offsetWidth: 80,
      offsetHeight: 40,
      closest: () => (hidden ? panel : null),
      getBoundingClientRect: () => ({ left: x, top: y, width: 80, height: 40 }),
      getAttribute: (name: string) => (name === 'aria-pressed' ? String(control === selected) : null),
      focus: () => {
        document.activeElement = node;
      },
      click: () => {
        clicked.push(control);
        if (node.onclick) {
          node.onclick({} as PointerEvent);
          return;
        }
        if (['weapons', 'lore', 'vessel'].includes(control)) selected = control;
        node.focus();
      },
    } as unknown as HTMLElement;
    nodes.push(node);
    return node;
  }
  const edges = new PadEdges();
  function pad(...pressed: number[]) {
    const buttons = Array.from({ length: 17 }, (_unused, i) => ({ pressed: pressed.includes(i) }) as GamepadButton);
    menuPad(menu, edges.read([{ connected: true, mapping: 'standard', buttons }])!);
  }
  function tap(button: number) {
    pad(button);
    pad();
  }
  function press(key: string, extra: Partial<KeyboardEvent> = {}) {
    let stopped = false;
    let prevented = false;
    recordKeys(menu, {
      key,
      target: document.activeElement,
      preventDefault: () => (prevented = true),
      stopPropagation: () => (stopped = true),
      ...extra,
    } as KeyboardEvent);
    assert.equal(prevented, stopped);
    return prevented;
  }
  return {
    menu,
    nodes,
    button,
    press,
    pad,
    tap,
    clicked,
    copy,
    active: () => document.activeElement?.dataset.fo,
    padFocus: () => padFocus,
  };
}

test('arrows and D-pad preserve the card column after reflow and reach Background when present', () => {
  for (const columns of [4, 2]) {
    const { button, press, tap, active, clicked, padFocus } = briefing();
    const cards = Array.from({ length: 4 }, (_unused, i) =>
      button('card' + i, 100 * (i % columns), 100 * Math.floor(i / columns)),
    );
    button('back', 0, 300);
    cards[0]!.focus();
    assert.ok(press('ArrowLeft'));
    assert.equal(active(), 'card' + (columns - 1));
    tap(15);
    assert.equal(active(), 'card0');
    tap(15);
    assert.ok(padFocus());
    assert.equal(active(), 'card1');
    if (columns === 2) {
      tap(13);
      assert.equal(active(), 'card3');
      press('ArrowUp');
      assert.equal(active(), 'card1');
      press('ArrowDown');
    }
    tap(13);
    assert.equal(active(), 'back');
    tap(13);
    assert.equal(active(), 'card0');
    assert.deepEqual(clicked, []);
    assert.equal(press('p'), false);
    assert.equal(press('i'), false);
    press('Escape');
    assert.deepEqual(clicked, ['dismiss']);
  }
});

test('the range follows displayed controls, including reversed motion buttons, five models and both variants', () => {
  const { button, press, tap, active, clicked } = briefing();
  const weapons = button('weapons', 0, 0);
  button('lore', 100, 0);
  button('vessel', 200, 0);
  button('close', 400, 0);
  button('sound', 400, 100);
  button('motion', 0, 100);
  for (let i = 0; i < 5; i++) button('gun' + i, i * 100, 200);
  button('mode0', 0, 300);
  button('mode1', 400, 300);
  button('review', 400, 400);
  weapons.focus();
  press('ArrowDown');
  assert.equal(active(), 'motion');
  tap(15);
  assert.equal(active(), 'sound');
  tap(13);
  assert.equal(active(), 'gun4');
  press('Home');
  assert.equal(active(), 'gun0');
  tap(15);
  tap(0);
  press('End');
  press('ArrowDown');
  assert.equal(active(), 'mode1');
  tap(14);
  tap(0);
  tap(13);
  assert.equal(active(), 'review');
  assert.deepEqual(clicked, ['gun1', 'mode0']);
  tap(5);
  assert.equal(active(), 'lore');
  press('E');
  assert.equal(active(), 'vessel');
  press('e', { repeat: true });
  assert.equal(active(), 'vessel');
  tap(5);
  assert.equal(active(), 'weapons');
  tap(4);
  assert.equal(active(), 'vessel');
  press('q');
  assert.equal(active(), 'lore');
  assert.deepEqual(clicked.slice(2), ['lore', 'vessel', 'weapons', 'vessel', 'lore']);
});

test('a side-by-side briefing enters the preview or the variants directly underneath each tab', () => {
  const { button, press, tap, active } = briefing();
  const weapons = button('weapons', 200, 0);
  const vessel = button('vessel', 900, 0);
  button('motion', 180, 200);
  button('sound', 460, 200);
  button('mode0', 720, 120);
  button('mode1', 940, 120);
  weapons.focus();
  press('ArrowDown');
  assert.equal(active(), 'motion');
  vessel.focus();
  tap(13);
  assert.equal(active(), 'mode1');
});

test('inspection keys dismiss one level, scrolling consumes a direction and Tab skips hidden controls', () => {
  const { button, press, tap, active, clicked, copy } = briefing();
  button('close', 500, 0).focus();
  button('motion', 100, 100, true);
  button('review', 500, 200);
  copy.scrollHeight = 220;
  tap(13);
  assert.equal(copy.scrollTop, 78);
  assert.equal(active(), 'close');
  assert.ok(press('Tab'));
  assert.equal(active(), 'review');
  press('Tab');
  assert.equal(active(), 'close');
  press('Tab', { shiftKey: true });
  assert.equal(active(), 'review');
  assert.equal(press('ArrowLeft', { altKey: true }), false);
  assert.equal(press('Escape', { isComposing: true }), false);
  assert.equal(press('p', { ctrlKey: true }), false);
  assert.equal(press('Escape', { repeat: true }), true);
  assert.deepEqual(clicked, []);
  for (const key of ['i', 'I', 'p', 'P', 'Escape']) assert.ok(press(key));
  tap(1);
  tap(9);
  assert.deepEqual(clicked, Array(7).fill('dismiss'));
});

test('a lost focus, held key, simultaneous back or direction never signs by accident', () => {
  const { button, press, tap, pad, active, clicked } = briefing();
  button('sign', 0, 200);
  button('back', 400, 200);
  tap(0);
  assert.equal(active(), 'back');
  assert.ok(press('Enter', { repeat: true }));
  assert.ok(press(' ', { repeat: true }));
  assert.equal(press('Enter'), false, 'a fresh Enter uses the native button click');
  pad(14, 0);
  assert.equal(active(), 'sign');
  pad();
  pad(1, 0);
  pad();
  assert.deepEqual(clicked, ['dismiss']);
  pad(0);
  pad(0);
  assert.deepEqual(clicked, ['dismiss', 'sign']);
  const retry = briefing();
  retry.tap(0);
  retry.press('Tab');
  retry.button('retry', 0, 0);
  retry.tap(0);
  assert.deepEqual(retry.clicked, []);
  retry.tap(0);
  assert.deepEqual(retry.clicked, ['retry']);
});

test('back restores the inspected card and tab, and Retry after a denied signature leaves every card usable', () => {
  const { menu, nodes, button, press, tap, active } = briefing();
  // Use the production panel, buttons and click handlers. This host only rebuilds the focusable
  // nodes when it receives markup, without needing an active movie, catalog or GPU.
  Object.defineProperty(menu.panel, 'innerHTML', {
    set(markup: string) {
      nodes.length = 0;
      for (const match of markup.matchAll(/<button\b[^>]*\bdata-fo="([^"]+)"/g))
        button(match[1]!, nodes.length * 100, 0);
    },
  });
  const sent: ToGame[] = [];
  let blocked = false;
  const panel = new FoundryPanel(
    menu.panel,
    { kind: 'foundry', alias: 'Kestrel', vessel: 'Night Watch', livery: 2, online: false, returning: false },
    (message) => sent.push(message),
    () => {
      if (blocked) throw Error('access denied');
      return { getItem: () => null, setItem: () => assert.fail('reading a briefing cannot write a crew') };
    },
    false,
  );
  menu.back = () => panel.back();
  const pick = (key: string) => {
    const target = nodes.find((node) => node.dataset.fo === key);
    assert.ok(target, key);
    target.focus();
    tap(0);
  };
  try {
    pick('card3');
    assert.equal(active(), 'weapons');
    pick('lore');
    pick('review');
    assert.equal(active(), 'back');
    press('Escape');
    assert.equal(active(), 'review');
    pick('close');
    assert.equal(active(), 'card3');
    tap(0);
    assert.equal(active(), 'lore');
    pick('review');
    blocked = true;
    pick('sign');
    assert.equal(active(), 'retry');
    assert.deepEqual(sent, []);
    blocked = false;
    tap(0);
    assert.equal(active(), 'card3');
    for (const key of ['card0', 'card1', 'card2', 'card3']) {
      pick(key);
      assert.equal(active(), key === 'card3' ? 'lore' : 'weapons');
      tap(1);
      assert.equal(active(), key);
    }
    pick('card1');
    pick('review');
    pick('sign');
    assert.deepEqual(sent, [{ kind: 'choice', choice: { kind: 'signPledge', faction: 'Jovian' } }]);
  } finally {
    panel.dispose();
  }
});
