import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Choice } from '../platform/messages.ts';
import type { OperationsMenu } from '../platform/operations.ts';
import type { Menus } from './menu.ts';
import { BUY_MS, OperationsDesk } from './operationsDesk.ts';

const MENU: OperationsMenu = {
  ...{ kind: 'operations', planet: 'Raum', name: 'Night Watch', livery: 5, modules: 0, ordnance: {} },
  ...{ bank: { credits: 0, alloy: 17, shards: 0 }, touch: false, pad: false },
};

// Node has no such class.
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  disconnect() {}
};

/** The desk open over stand-ins for the parts of the page it asks for, each made the first time it is asked for. */
function open(menu = MENU) {
  const chosen: Choice[] = [];
  const windows: unknown[] = [];
  const parts = new Map<string, Record<string, unknown>>();
  const clicks = new Map<string, () => void>();
  const page = { activeElement: null as unknown, defaultView: { devicePixelRatio: 2 }, getElementById: () => null };
  const part = (id: string) => {
    if (!parts.has(id)) {
      const made: Record<string, unknown> = {
        ...{
          id,
          dataset: {},
          style: { setProperty() {} },
          value: '',
          isConnected: true,
          innerHTML: '',
          textContent: '',
        },
        ...{ setAttribute() {}, removeAttribute() {}, addEventListener() {}, contains: () => false },
        ...{ querySelector: () => null, matches: (asked: string) => asked.includes('#' + id) },
        getBoundingClientRect: () => ({ width: 1000, height: 300 }),
        transferControlToOffscreen: () => 'canvas',
      };
      made['focus'] = () => (page.activeElement = made);
      parts.set(id, made);
    }
    return parts.get(id)!;
  };
  const menus = {
    ...{ page, part, prefs: { steady: true }, choose: (choice: Choice) => chosen.push(choice) },
    click: (id: string, act: () => void) => clicks.set(id, act),
    panel: { querySelector: (asked: string) => part(asked.replace('#', '')), querySelectorAll: () => [] },
  } as unknown as Menus;
  const desk = new OperationsDesk(menus, menu, (window) => windows.push(window));
  const asked = () => chosen.filter(({ kind }) => !['refit', 'click'].includes(kind));
  const said = () => part('opSaid')['textContent'];
  /** The pad's A, held on the button from `from` to `to`, milliseconds. */
  const hold = (from: number, to: number) => {
    part('opBuy')['focus'] = undefined;
    page.activeElement = part('opBuy');
    desk.frame(from, true, true);
    desk.frame(to, false, true);
    desk.frame(to + 1, false, false);
  };
  const type = (name: string) => {
    part('hullName')['value'] = name;
    clicks.get('rlivery')!();
  };
  return { desk, chosen, windows, asked, said, hold, type, part, clicks };
}
test('the button buys once it is held to its end, once a hold, and answers when the game does', () => {
  const { desk, asked, said, hold } = open();
  desk.turn(-1);
  hold(0, BUY_MS / 2);
  assert.deepEqual([asked(), said()], [[], 'Hold until the bar fills.']);
  desk.frame(1000, true, true);
  for (const now of [1000 + BUY_MS, 1100 + BUY_MS, 1900 + BUY_MS]) desk.frame(now, false, true);
  assert.deepEqual(asked(), [{ kind: 'module', module: 0, level: 1 }]);
  desk.update({ ...MENU, modules: 1, bank: { ...MENU.bank, alloy: 11 } });
  assert.equal(said(), 'Bays I is fitted.');
});

test('a press kept down buys one rank, however soon the game answers', () => {
  const menu = { ...MENU, modules: 63, bank: { ...MENU.bank, alloy: 99 } };
  const { desk, asked, part } = open(menu);
  desk.turn(1);
  part('opBuy')['focus'] = undefined;
  (desk as unknown as { menus: { page: { activeElement: unknown } } }).menus.page.activeElement = part('opBuy');
  desk.frame(0, true, true);
  for (const now of [BUY_MS, BUY_MS + 16, BUY_MS + 32]) desk.frame(now, false, true);
  desk.update({ ...menu, ordnance: { supply: 2 } });
  for (let now = BUY_MS + 48; now < 9000; now += 100) desk.frame(now, false, true);
  assert.deepEqual(asked(), [{ kind: 'ordnance', id: 'supply', rank: 2 }]);
});

test('an answer is known by what was asked for, whichever tab is open by then', () => {
  const { desk, said, part } = open();
  part('hullName')['value'] = 'Rook';
  (part('registry')['onsubmit'] as (event: unknown) => void)({ preventDefault() {} });
  desk.turn(1);
  desk.update({ ...MENU, name: 'Rook' });
  assert.equal(said(), 'Your vessel is saved.');
});

test('going from the pad to the mouse changes the hints and builds nothing again under the button pressed', () => {
  const { desk, part } = open({ ...MENU, pad: true });
  part('opDetail')['innerHTML'] = 'as it was';
  desk.update(MENU);
  assert.deepEqual([part('opDetail')['innerHTML'], part('pause')['dataset']], ['as it was', { by: 'keys' }]);
  desk.update({ ...MENU, bank: { ...MENU.bank, alloy: 3 } });
  assert.notEqual(part('opDetail')['innerHTML'], 'as it was');
});

test('a purchase the game never answers is said, and what cannot be bought is never asked for', () => {
  const lost = open();
  lost.desk.turn(-1);
  lost.hold(0, BUY_MS);
  lost.desk.frame(BUY_MS + 7000, false, false);
  assert.equal(lost.said(), 'Nothing changed, so try once more.');
  lost.desk.update({ ...MENU, modules: 1, bank: { ...MENU.bank, alloy: 11 } });
  assert.match(String(lost.part('opDetail')['innerHTML']), /Fitted/, 'and an answer that comes late is still shown');
  const poor = open({ ...MENU, bank: { ...MENU.bank, alloy: 5 } });
  poor.desk.turn(-1);
  poor.hold(0, BUY_MS * 2);
  assert.deepEqual(poor.asked(), []);
  const away = open();
  away.desk.turn(-1);
  away.desk.frame(0, false, true);
  away.desk.frame(BUY_MS * 2, false, true);
  assert.deepEqual(away.asked(), [], 'a press from before the screen opened buys nothing');
});

test('leaving with a name or paint not saved is warned of once; saved, or as it was, it leaves at once', () => {
  const { desk, asked, said, type, part } = open();
  type('Far Meridian');
  desk.back();
  assert.deepEqual([asked(), said()], [[], 'Leave again to drop your unsaved changes.']);
  desk.back();
  assert.deepEqual(asked(), [{ kind: 'resume' }]);
  const saving = open();
  saving.type('Far Meridian');
  (saving.part('registry')['onsubmit'] as (event: unknown) => void)({ preventDefault() {} });
  assert.deepEqual(saving.asked(), [{ kind: 'commission', name: 'Far Meridian', livery: 6 }]);
  saving.desk.update({ ...MENU, name: 'Far Meridian', livery: 6 });
  assert.equal(saving.said(), 'Your vessel is saved.');
  saving.desk.back();
  assert.deepEqual(saving.asked().at(-1), { kind: 'resume' });
  assert.ok(part('opDetail')['innerHTML']);
});

test('the ship is shown as it is tried, in a window handed over once and taken back as the screen closes', () => {
  const { desk, chosen, windows, type } = open({ ...MENU, modules: 1 });
  type('Rook');
  const paint = { kind: 'refit', vessel: 'Rook', livery: 6 } as const;
  assert.deepEqual(chosen.at(-1), { ...paint, part: 'ship', modules: 1 });
  desk.turn(-1);
  assert.deepEqual(chosen.at(-1), { ...paint, part: 'bays', modules: 2 }, 'with the level picked, and the paint kept');
  desk.dispose();
  assert.deepEqual(windows, [{ canvas: 'canvas', width: 1440, height: 432 }, null]);
});
