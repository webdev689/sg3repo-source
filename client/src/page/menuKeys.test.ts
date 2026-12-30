import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Paused } from '../platform/messages.ts';
import { deployedAt, pausedAt } from './pausedForTests.ts';
import { pausedCard } from './menuPauseText.ts';
import { freshPrefs } from './menuText.ts';
import { PadReader } from './input.ts';
import { cardPad } from './inspect.ts';
import { menuPad, PadEdges, type Panel, pauseTabs, recordKeys } from './menuKeys.ts';
import { recordMove, showsCrew, stopFrom, tabFrom } from './menuKeys.ts';
import { cargoDesk } from './cargoDesk.ts';
import { openPage } from './deskPageForTests.ts';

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

const pad = (pressed: readonly number[], index = 0, mapping: GamepadMappingType = 'standard') => ({
  ...{ connected: true, index, mapping, timestamp: pressed.length, axes: [] },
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

test('beside a wheel or a stick, the pad that plays the game works the menus too, pressed and held', () => {
  const [edges, game] = [new PadEdges(), new PadReader()];
  const pads = [pad([], 0, ''), pad([0, 2], 1)];
  assert.equal(game.read(pads)?.pressed[0], true);
  const tap = edges.read(pads);
  assert.deepEqual([tap?.(0), tap?.(2)], [true, true]);
  assert.equal(edges.held(2), true);
  edges.read([]);
  assert.equal(edges.held(2), false);
  assert.equal(edges.read([pad([0], 0, ''), null])?.(0), true, 'with no other pad, whatever there is');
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
    firstPauseTab: 0,
    pauseSelect: (index) => done.push(`tab ${index}`),
    turnOperations: (step) => done.push(`turn ${step}`),
    back: () => done.push('back'),
    resume: () => done.push('resume'),
    changed: (control) => done.push(`changed ${control.value}`),
  };
  return { menu, done, attributes, volume };
}

test("a pad's B and Start go back, and LB and RB turn only the tabs of the pause menu and the large screen, showing the focus as a pad's", () => {
  for (const button of [1, 9]) {
    const { menu, done } = menuOn('create');
    menuPad(menu, (asked) => asked === button);
    assert.deepEqual(done, ['back']);
  }
  const paused = menuOn('paused', 1);
  menuPad(paused.menu, (asked) => asked === 4);
  menuPad(paused.menu, (asked) => asked === 5);
  assert.deepEqual(paused.done, ['tab 0', 'tab 2']);
  assert.ok(paused.attributes.has('data-pad'));
  const history = menuOn('history');
  menuPad(history.menu, (asked) => asked === 5);
  assert.deepEqual(history.done, []);
  assert.ok(!history.attributes.has('data-pad'));
  const screen = menuOn('operations', 2);
  menuPad(screen.menu, (asked) => asked === 5);
  press(screen.menu, 'q');
  assert.deepEqual(screen.done, ['turn 1', 'turn -1']);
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

test('on the commander screen a held Enter presses once, and A does nothing while the screen waits', () => {
  const { menu } = menuOn('commanders');
  assert.equal(press(menu, 'Enter'), false, "the first is the button's own");
  assert.equal(press(menu, 'Enter', { repeat: true }), true);
  let clicks = 0;
  const waiting = { getAttribute: () => 'true', click: () => clicks++, focus: () => clicks++ };
  Object.assign(menu.panel, { ownerDocument: { activeElement: waiting }, querySelectorAll: () => [waiting] });
  menuPad(menu, (button) => button === 0);
  assert.equal(clicks, 0);
});

test("a keydown with no key, as Chrome's autofill sends in the sign-in form, does nothing", () => {
  for (const route of ['account', 'paused'] as const) {
    const { menu, done } = menuOn(route);
    assert.equal(
      press(menu, undefined as unknown as string, { target: { type: 'password', getAttribute: () => null } }),
      false,
    );
    assert.deepEqual(done, []);
  }
});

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

test('the field mute key also works in pause and is ignored by forms', () => {
  const { menu, done } = menuOn('paused');
  assert.ok(press(menu, 'u'));
  press(menu, 'u', { repeat: true });
  press(menu, 'U');
  assert.deepEqual(done, ['changed 0', 'changed 0.78']);
  assert.equal(press(menuOn('account').menu, 'u'), false);
});

/** Visible stops in DOM order, with the same focus target for keyboard and pad. */
function pausedStops() {
  const { menu, done } = menuOn('paused');
  const ownerDocument = { activeElement: { id: '' } };
  const nodes: object[] = [];
  function stop(id: string, parentElement?: { id: string }) {
    const node = {
      id,
      parentElement,
      offsetWidth: 1,
      offsetHeight: 1,
      tabIndex: 0,
      getAttribute: () => null,
      hasAttribute: () => false,
      focus() {
        ownerDocument.activeElement = this;
      },
    };
    nodes.push(node);
    return node;
  }
  Object.assign(menu.panel, { ownerDocument, querySelectorAll: () => nodes });
  return { menu, done, stop, active: () => ownerDocument.activeElement.id };
}

test('an outgoing tab and a closing dialog no longer receive arrows or controller presses while still painted', () => {
  const { menu, stop, active } = pausedStops();
  stop('continue').focus();
  for (const match of ['[hidden] *', '[inert] *', 'dialog:not([open]) *'])
    Object.assign(stop('retiring'), { matches: (selector: string) => selector.includes(match) });
  stop('pauseTab2');
  press(menu, 'ArrowDown');
  assert.equal(active(), 'pauseTab2');
  menuPad(menu, (button) => button === 12);
  assert.equal(active(), 'continue');
});

test('short screens scroll the welcome letter vertically and keep horizontal controls for the reply', () => {
  const { menu, stop, active } = pausedStops();
  const letter = { ...menu, route: 'welcome' };
  stop('exploreCourt');
  const begin = stop('beginWatch');
  const body = { scrollTop: 0, clientHeight: 100, scrollHeight: 185 };
  Object.assign(menu.panel, { querySelector: (name: string) => (name === '.arrivalBody' ? body : begin) });
  menuPad(letter, (button) => button === 0);
  assert.equal(active(), 'beginWatch', 'recovering lost focus never selects Skip');
  press(letter, 'ArrowDown');
  assert.equal(body.scrollTop, 78);
  menuPad(letter, (button) => button === 12);
  assert.equal(body.scrollTop, 0);
  assert.equal(active(), 'beginWatch');
  menuPad(letter, (button) => button === 14);
  assert.equal(active(), 'exploreCourt');
  body.scrollHeight = body.clientHeight;
  press(letter, 'ArrowDown');
  assert.equal(active(), 'beginWatch');
});

test('pack arrows and D-pad follow columns, skip empty slots and exit at both edges', () => {
  const { menu, stop, active } = pausedStops();
  const grid = { id: 'packGrid' };
  stop('sortPack');
  const slots = Array.from({ length: 13 }, (_unused, i) => stop('slot' + i, grid));
  stop('packAction');
  slots[4]!.focus();
  press(menu, 'ArrowDown');
  assert.equal(active(), 'slot10');
  menuPad(menu, (button) => button === 13);
  assert.equal(active(), 'slot12');
  press(menu, 'ArrowDown');
  assert.equal(active(), 'packAction');
  slots[6]!.focus();
  menuPad(menu, (button) => button === 12);
  assert.equal(active(), 'slot0');
  press(menu, 'ArrowRight');
  assert.equal(active(), 'slot1');
  press(menu, 'ArrowUp');
  assert.equal(active(), 'sortPack');
});

test('pad moves speech and master by five percent and mouse speed by one step', () => {
  const { menu, stop, done } = pausedStops();
  for (const id of ['volume', 'speech', 'sens']) {
    const slider = Object.assign(stop(id), {
      type: 'range',
      value: 50,
      stepUp(n: number) {
        this.value += n;
      },
      stepDown(n: number) {
        this.value -= n;
      },
    });
    slider.focus();
    menuPad(menu, (button) => button === 15);
    menuPad(menu, (button) => button === 14);
  }
  assert.deepEqual(done, ['changed 55', 'changed 50', 'changed 55', 'changed 50', 'changed 51', 'changed 50']);
});

test('Home and End reach the first and last tab from a tab; a chord with Ctrl is left to the browser', () => {
  const { menu, done } = menuOn('paused', 2);
  const tab = { getAttribute: (name: string) => (name === 'role' ? 'tab' : null) };
  press(menu, 'Home', { target: tab });
  press(menu, 'End', { target: tab });
  assert.equal(press(menu, 'q', { ctrlKey: true }), false);
  assert.deepEqual(done, ['tab 0', 'tab 3']);
});

test('Home reaches Commander when Starfarer is unavailable outside a mission', () => {
  const { menu, done } = menuOn('paused', 2);
  const tab = { getAttribute: (name: string) => (name === 'role' ? 'tab' : null) };
  const outside = { ...menu, firstPauseTab: 1 };
  press(outside, 'Home', { target: tab });
  press(outside, 'End', { target: tab });
  assert.deepEqual(done, ['tab 1', 'tab 3']);
});

test('intro keeps input in Settings and ignores inventory shortcuts on other non-deployments', () => {
  for (const firstPauseTab of [1, 3]) {
    const { menu, done } = menuOn('paused', firstPauseTab);
    const open = { ...menu, firstPauseTab };
    press(open, 'I');
    if (firstPauseTab === 3) {
      press(open, 'q');
      press(open, 'E');
      for (const key of [4, 5]) menuPad(open, (button) => button === key);
    }
    assert.deepEqual(done, []);
    press(open, 'Escape');
    press(open, 'p');
    menuPad(open, (button) => button === 9);
    assert.deepEqual(done, ['resume', 'resume', 'back']);
  }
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

test('a changed crew draws the tabs that show it again, and never those that hold what a player types', () => {
  assert.deepEqual(
    pauseTabs.filter((_tab, index) => showsCrew(index)),
    ['Starfarer', 'Commander'],
  );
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
    closest: (name: string) => (name === '[data-settings]' ? { querySelector: () => null } : null),
    dispatchEvent: (event: Event) => (heard.push(choice.selectedIndex), event.type === 'change'),
  };
  Object.assign(menu.panel, { ownerDocument: { activeElement: choice }, querySelectorAll: () => [choice] });
  press(menu, 'ArrowRight', { target: choice });
  menuPad(menu, (button) => button === 15);
  menuPad(menu, (button) => button === 15);
  press(menu, 'ArrowLeft', { target: choice });
  assert.deepEqual(heard, [1, 2, 1]);
});

test('U restores custom volume in Settings and the controller changes all sound buses by five percent', () => {
  const { menu, volume } = menuOn('paused', 3);
  Object.assign(menu, { prefs: { restoreVolume: 0.43 } });
  volume.value = '0';
  press(menu, 'u');
  assert.equal(volume.value, '0.43');
  const stops = pausedStops();
  for (const id of ['ambience', 'music', 'effects']) {
    const control = Object.assign(stops.stop(id), {
      type: 'range',
      value: 70,
      stepDown(count: number) {
        this.value -= count;
      },
    });
    control.focus();
    menuPad(stops.menu, (button) => button === 14);
    assert.equal(control.value, 65);
  }
});

test('Gameplay offers the current First Watch action only in Sol Court and aboard the vessel', () => {
  const prefs = freshPrefs(false);
  for (const context of ['city', 'vessel'] as const) {
    const render = (change: Partial<Paused>) => pausedCard(pausedAt('orbit', { context, ...change }), prefs);
    assert.doesNotMatch(render({}), /firstWatch/);
    for (const [firstWatch, verb] of [
      ['start', 'Start'],
      ['stop', 'Pause'],
      ['resume', 'Resume'],
      ['replay', 'Replay'],
    ] as const) {
      const card = render({ firstWatch });
      assert.equal(card.match(/id="firstWatch"/g)?.length, 1);
      const gameplay = card.slice(card.indexOf('id="stGroup-gameplay"'), card.indexOf('id="stGroup-display"'));
      assert.ok(gameplay.includes('id="firstWatch" aria-describedby="watchHint">' + verb + ' First Watch</button>'));
      assert.match(gameplay, /<small id="watchHint">[^<]+<\/small>/);
    }
    for (const change of [{ practice: true }, { drill: true }])
      assert.doesNotMatch(render({ firstWatch: 'start', ...change }), /firstWatch/);
  }
  for (const context of ['deployment', 'intro'] as const)
    assert.doesNotMatch(pausedCard(pausedAt('boss', { context, firstWatch: 'resume' }), prefs), /firstWatch/);
});

test('a controller enters the active settings group and can return without passing every category', () => {
  const { menu, stop, active } = pausedStops();
  const category = stop('stPick-audio');
  const slider = stop('volume');
  let opened = false;
  const group = { querySelector: () => slider };
  Object.assign(category, {
    hasAttribute: (name: string) => name === 'data-category',
    click: () => {
      opened = true;
    },
  });
  Object.assign(slider, { closest: (name: string) => (name === '[data-settings]' ? group : null) });
  Object.assign(menu.panel, { querySelector: (name: string) => (name.startsWith('button') ? category : group) });
  category.focus();
  menuPad(menu, (button) => button === 15);
  assert.equal(opened, true);
  assert.equal(active(), 'volume');
  menuPad(menu, (button) => button === 12);
  assert.equal(active(), 'stPick-audio');
});

test('Down returns to the selected Settings category and Up leaves key bindings only at the top', () => {
  const { menu, stop, active } = pausedStops();
  const tab = stop('pauseTab3');
  stop('stPick-audio');
  const category = stop('stPick-bindings');
  stop('stPick-account');
  const group = { querySelector: (selector: string) => (selector === '.stRows' ? table : null) };
  const table = Object.assign(stop('keyBindings'), {
    classList: { contains: (name: string) => ['stRows', 'pScroll'].includes(name) },
    scrollTop: 78,
    clientHeight: 100,
    closest: (name: string) => (name === '[data-settings]' ? group : null),
  });
  Object.assign(category, { hasAttribute: (name: string) => name === 'data-category', click() {} });
  Object.assign(menu.panel, { querySelector: (name: string) => (name.startsWith('button') ? category : group) });
  tab.focus();
  press(menu, 'ArrowDown');
  assert.equal(active(), 'stPick-bindings');
  menuPad(menu, (button) => button === 15);
  assert.equal(active(), 'keyBindings');
  press(menu, 'ArrowUp');
  assert.equal(table.scrollTop, 0);
  assert.equal(active(), 'keyBindings');
  menuPad(menu, (button) => button === 12);
  assert.equal(active(), 'stPick-bindings');
});

test('Up and Down, keys or pad, scroll the open policy, whose one button is at its foot', () => {
  const { menu } = menuOn('policy');
  const card = { scrollTop: 0, clientHeight: 100 };
  const back = { offsetWidth: 1, offsetHeight: 1, tabIndex: 0, getAttribute: () => null, hasAttribute: () => false };
  Object.assign(menu.panel, { querySelector: () => card, querySelectorAll: () => [back] });
  recordMove(menu, 'ArrowDown');
  assert.equal(card.scrollTop, 78);
  recordMove(menu, 'ArrowUp', true);
  assert.equal(card.scrollTop, 0);
});

test('the registry keeps the caret and IME keys, while vertical arrows reach the same stops as the pad', () => {
  const { menu, stop, active } = pausedStops();
  const form = { ...menu, route: 'commission' };
  const hull = stop('hullName');
  const target = { id: 'hullName', type: 'text' };
  stop('suggest');
  stop('rlivery');
  stop('rpattern');
  stop('go');
  hull.focus();
  assert.equal(press(form, 'ArrowLeft', { target }), false);
  assert.equal(press(form, 'ArrowRight', { target }), false);
  assert.equal(press(form, 'ArrowDown', { target, isComposing: true }), false);
  assert.equal(active(), 'hullName');
  assert.ok(press(form, 'ArrowDown', { target }));
  assert.equal(active(), 'suggest');
  menuPad(form, (id) => id === 12);
  assert.equal(active(), 'hullName');
  assert.ok(press(form, 'ArrowUp', { target }));
  assert.equal(active(), 'go');
  menuPad(form, (id) => id === 12);
  assert.equal(active(), 'rpattern');
  assert.ok(press(form, 'ArrowUp'));
  assert.equal(active(), 'rlivery');
  menuPad(form, (id) => id === 13);
  assert.equal(active(), 'rpattern');
  assert.ok(press(form, 'ArrowDown'));
  assert.equal(active(), 'go');
});

test('wrist access, field audio and movement tips reflect the active controls', () => {
  const page = (change: Partial<Paused>) => pausedCard(deployedAt('breach', change), freshPrefs(false));
  const keys = page({});
  for (const text of [keys, page({ touch: true })]) assert.doesNotMatch(text, /Switch view|third person/i);
  assert.match(keys, /Vehicle camera<\/th><td>V<\/td><td>D-pad right</);
  assert.match(page({ touch: true }), /Vehicle camera<\/th><td>View</);
  assert.match(keys, /Codex<\/th><td>M<.*Starfarer<\/th><td>Tab \/ I<.*Start/);
  assert.match(keys, /Mute \/ Unmute<\/th><td>U</);
  assert.match(keys, /Call orbital<\/th><td>Tap Q, then a number<.*Hold ↑ \+ face button/);
  assert.match(keys, /Track task<\/th><td>Up \/ Down<.*Zoom map<\/th><td>E \/ Enter<.*Close Codex<\/th><td>Esc \/ M/);
  assert.match(page({ touch: true }), /Tap pin or task.*Tap map.*Tap ×/);
  assert.doesNotMatch(keys, /Arm from wrist|Focus map \/ orbitals|Choose route \/ payload/);
  assert.doesNotMatch(page({ ordnance: 'locked' }), /Throw armed beacon/);
  assert.match(page({ ordnance: 'ready' }), /Throw armed beacon<\/th><td>Q<.*D-pad up/);
  const mission = page({ ordnance: 'ready', brought: [7, 8, 2, 6] });
  assert.match(mission, /Aim the call<\/th><td>Keep holding the number<.*Let go \/ Right-click<.*Let go \/ LT/);
  assert.doesNotMatch(mission, /Throw armed beacon|Refill ordnance|Grenades hit/);
  const armed = page({ brought: [12, 13] });
  assert.match(armed, /Refill ordnance<\/th><td>Tap T<\/td><td>Tap D-pad down<.*Grenades hit \/ bounce<\/th><td>B</);
  assert.match(keys, /id="app"/);
  assert.match(keys, /Use Medpatch \/ Inspect Utility<\/th><td>F<\/td><td>D-pad left</);
  assert.match(pausedCard(pausedAt('breach'), freshPrefs(false)), /Call the boost pack at the west relay/);
  assert.doesNotMatch(keys, /west relay/);
  assert.match(page({ touch: true }), /Call orbital<\/th><td>Orbitals \/ item/);
  assert.match(page({ touch: true, brought: [4] }), /Boost in air.*Starfarer<\/th><td>Pause/);
  assert.doesNotMatch(page({ drill: true }), /boost pack/i);
  assert.doesNotMatch(keys, /squad/i, 'nobody to order');
  const team = page({ squad: true, canOrder: false });
  assert.match(team, /Revive a squadmate.*Carry \/ Set down/);
  assert.doesNotMatch(team, /Order the squad|Cancel orders/);
  const crew = page({ squad: true, canOrder: true });
  assert.match(crew, /Order the squad<\/th><td>Hold T \+ number<.*Hold ↓ \+ face button/);
  assert.match(crew, /Cancel orders.*Release held T.*Release held ↓/);
  const touch = page({ squad: true, canOrder: true, touch: true, brought: [13] });
  assert.match(touch, /Let go \/ II \(pause\).*Refill ordnance.*Fill.*Squad \/ order.*Tap Squad again/);
});

test('Right reaches both film controls at maximum rank and Left returns to the selected row', () => {
  const { menu } = menuOn('operations');
  let focused = 'op-lobber';
  let modal = false;
  const buttons = ['op-lobber', 'op-supply', 'opPlayback', 'opZoom'].map((id) => ({
    id,
    offsetWidth: 45,
    offsetHeight: 45,
    tabIndex: 0,
    getAttribute: () => null,
    hasAttribute: (key: string) => key === 'data-ordnance' && id.startsWith('op-'),
    closest: (selector: string) => (modal && selector === '.opFilm:modal' ? {} : null),
    focus: () => {
      focused = id;
    },
  }));
  const panel = {
    ownerDocument: {
      get activeElement() {
        return buttons.find((b) => b.id === focused);
      },
      getElementById: (id: string) => buttons.find((b) => b.id === id),
    },
    querySelector: () => buttons[0],
    querySelectorAll: () => buttons,
  } as unknown as HTMLElement;
  const move = (key: string, id: string) => {
    recordMove({ ...menu, panel }, key, true);
    assert.equal(focused, id);
  };
  move('ArrowRight', 'opPlayback');
  move('ArrowUp', 'op-lobber');
  move('ArrowRight', 'opPlayback');
  move('ArrowRight', 'opZoom');
  modal = true;
  move('ArrowDown', 'opPlayback');
  move('ArrowUp', 'opZoom');
  modal = false;
  move('ArrowLeft', 'opPlayback');
  move('ArrowLeft', 'op-lobber');
});

test('on a card over the pause menu B answers its question first, LB and RB scroll it, and what opens is reached', () => {
  const page = openPage();
  page.body.innerHTML = '<button id="opener"></button><dialog id="sfCard"><button></button></dialog>';
  const items = [{ id: 'a', kind: 'frag', count: 2, tier: 0, x: 0, y: 0 }] as const;
  const pack = { key: 'pack', name: 'Small pack', grid: { width: 5, height: 4, items } };
  const storage = cargoDesk(page.body as unknown as HTMLElement, { lockers: [pack] }, () => undefined);
  const tapOn = (card: string, button: number) =>
    cardPad(page.find(card) as unknown as HTMLDialogElement, (asked) => asked === button);
  storage.open(page.find('#opener') as unknown as HTMLButtonElement);
  const [open, back, start, left, right, below] = [0, 1, 9, 4, 5, 13];
  for (const answer of [back, start]) {
    page.find('[data-do=dismantle]').click();
    tapOn('#cgCard', answer);
    assert.ok(page.find('#cgCard').open, 'the question alone is answered');
    assert.ok(page.activeElement.matches('[data-do=dismantle]'));
  }
  const reading = page.find('.cgReading');
  tapOn('#cgCard', right);
  assert.ok(reading.scrollTop > 0);
  tapOn('#cgCard', left);
  assert.equal(reading.scrollTop, 0);
  // A weapon's perks are read there, each closed until it is pressed.
  reading.insertAdjacentHTML('beforeend', '<details><summary>Deadeye</summary></details>');
  const perk = page.find('summary');
  for (let i = 0; i < 9 && page.activeElement !== perk; i++) tapOn('#cgCard', below);
  assert.ok(page.activeElement === perk);
  tapOn('#cgCard', open);
  assert.ok(page.find('details').open);
  tapOn('#cgCard', back);
  assert.equal(page.find('#cgCard').open, false);
  page.find('#sfCard').showModal();
  tapOn('#sfCard', right);
  assert.ok(page.find('#sfCard').scrollTop > 0);
  tapOn('#sfCard', back);
  assert.equal(page.find('#sfCard').open, false);
});

test('keyboard and gamepad step through presets, ordnance mode and the long control reference in order', () => {
  const { menu, stop, active } = pausedStops();
  const changes: string[] = [];
  const choice = (id: string, count: number) =>
    Object.assign(stop(id), {
      tagName: 'SELECT',
      selectedIndex: 0,
      options: Array.from({ length: count }),
      dispatchEvent(event: Event) {
        changes.push(id + ' ' + event.type);
      },
    });
  const scroller = Object.assign(stop('keyBindings'), {
    classList: { contains: (name: string) => name === 'pScroll' },
    scrollTop: 0,
    clientHeight: 100,
  });
  const preset = choice('keyPreset', 3);
  const mode = choice('ordnanceMode', 2);
  stop('controlReference', scroller);
  preset.focus();
  press(menu, 'ArrowRight');
  menuPad(menu, (button) => button === 15);
  assert.equal(preset.selectedIndex, 2);
  menuPad(menu, (button) => button === 13);
  assert.equal(active(), 'ordnanceMode');
  press(menu, 'ArrowRight');
  assert.equal(mode.selectedIndex, 1);
  menuPad(menu, (button) => button === 15);
  assert.deepEqual(changes, ['keyPreset change', 'keyPreset change', 'ordnanceMode change']);
  press(menu, 'ArrowDown');
  assert.equal(active(), 'controlReference');
  menuPad(menu, (button) => button === 13);
  assert.equal(scroller.scrollTop, 78);
  assert.equal(active(), 'controlReference');
  press(menu, 'ArrowUp');
  assert.equal(scroller.scrollTop, 0);
});
