import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Choice } from '../platform/messages.ts';
import type { Menus } from './menu.ts';
import { openCommission } from './menuForms.ts';

/** The registry of a vessel in orbit with those modules and that Alloy, its parts read by their ids. */
function registry(modules: number, alloy: number) {
  const choices: Choice[] = [];
  const clicks = new Map<string, () => void>();
  const panel = { innerHTML: '' };
  type Part = { textContent: string; value: string; hidden: boolean; disabled: boolean; pressed: string };
  const parts = new Map<string, Part>();
  let focused = '';
  const part = (id: string) => {
    assert.ok(panel.innerHTML.includes(`id="${id}"`), id);
    const made = {
      ...{ textContent: '', value: '', hidden: id === 'refit', disabled: false, pressed: '', isConnected: true },
      style: { setProperty: () => undefined },
      setAttribute: (key: string, value: string) => key === 'aria-pressed' && (parts.get(id)!.pressed = value),
      removeAttribute: () => undefined,
      focus: () => (focused = id),
    };
    if (!parts.has(id)) parts.set(id, made);
    return parts.get(id)!;
  };
  const click = (id: string, act: () => void) => part(id) && clicks.set(id, act);
  const menus = { panel, part, click, choose: (choice: Choice) => choices.push(choice) } as unknown as Menus;
  const orbit = { planet: 'Raum', modules, alloy };
  openCommission(menus, { kind: 'commission', recruit: 'Mara', name: 'Rook', livery: 7, orbit });
  const press = (id: string) => clicks.get(id)!();
  const text = (id: string) => part(id).textContent;
  const prices = () => [0, 1, 2].map((index) => text('modulePrice' + index));
  const picked = () => [0, 1, 2].filter((index) => part('module' + index).pressed === 'true');
  return { choices, press, part, text, prices, picked, focused: () => focused };
}

const shown = (modules: number): Choice => ({ kind: 'livery', livery: 7, vessel: 'Rook', modules });

test('the large screen turns to the modules, shows each on the hull and buys the one chosen', () => {
  const { choices, press, part, text, prices, picked, focused } = registry(1, 17);
  assert.deepEqual([part('registry').hidden, part('refit').hidden], [false, true]);
  assert.deepEqual(choices.at(-1), shown(1), 'the paint shows on the vessel as it is');
  press('turnPage');
  assert.deepEqual([part('registry').hidden, part('refit').hidden, text('turnPage')], [true, false, 'Registry']);
  assert.deepEqual([picked(), prices()], [[1], ['Upgraded', '8 Alloy', '8 Alloy']], 'the first not yet bought');
  assert.deepEqual(choices.at(-1), shown(3));
  press('module2');
  assert.deepEqual([choices.at(-1), text('upgrade')], [shown(5), 'Upgrade bridge']);
  press('upgrade');
  assert.deepEqual(choices.at(-1), { kind: 'module', module: 2 });
  assert.deepEqual([text('alloyHeld'), prices()], ['9', ['Upgraded', '8 Alloy', 'Upgraded']]);
  assert.deepEqual([part('upgrade').disabled, text('upgrade'), focused()], [true, 'Upgraded', 'module2']);
  press('module1');
  assert.deepEqual([choices.at(-1), part('upgrade').disabled], [shown(7), false], 'the one bought stays on');
  press('turnPage');
  assert.deepEqual([part('registry').hidden, choices.at(-1)], [false, shown(5)], 'the one not bought is off again');
  press('cancel');
  assert.deepEqual(choices.at(-1), { kind: 'resume' });
});

test('a module there is not Alloy for shows on the hull, but only says what is missing', () => {
  const { choices, press, part, text } = registry(0, 5);
  press('turnPage');
  assert.deepEqual([choices.at(-1), part('upgrade').disabled], [shown(1), true]);
  assert.equal(text('refitNote'), 'You need 3 more Alloy. Missions pay it.');
  press('leave');
  assert.deepEqual(choices.at(-1), { kind: 'resume' });
});
