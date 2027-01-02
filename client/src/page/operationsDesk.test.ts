import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import { marketKey } from '../../../shared/crew/market.ts';
import { marketDesk } from '../../../shared/crew/marketDesk.ts';
import type { Choice } from '../platform/messages.ts';
import type { OperationsMenu } from '../platform/operations.ts';
import { LEVEL_ALLOY } from '../platform/vesselModules.ts';
import type { Menus } from './menu.ts';
import { BUY_MS, OperationsDesk } from './operationsDesk.ts';

const MENU: OperationsMenu = {
  ...{ kind: 'operations', planet: 'Raum', name: 'Night Watch', livery: 5, interior: 9, modules: 0, ordnance: {} },
  brought: ['gatling', 'supply', 'artillery', 'boost'],
  ...{ bank: { credits: 0, alloy: LEVEL_ALLOY[0] + 10 }, touch: false, pad: false },
  ...{ commander: 'Rook', online: false, settled: true },
};

// Node has no such class.
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  disconnect() {}
};

const noCrew = () => ({ getItem: () => null, setItem() {} });

/** The desk open over stand-ins for the parts of the page it asks for, each made the first time it is asked for. */
function open(menu = MENU, crew: () => Pick<Storage, 'getItem' | 'setItem'> = noCrew) {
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
        ...{ setAttribute() {}, removeAttribute() {}, contains: () => false },
        addEventListener(type: string, heard: (event: unknown) => void) {
          if (id === 'opView') made[type === 'click' ? 'press' : type] = heard;
        },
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
    crewBook: () => ({
      ...{ open: crew, ask: () => Promise.resolve() },
      watch: (heard: () => void) => ((heardCrew = heard), () => (heardCrew = undefined)),
    }),
    panel: { querySelector: (asked: string) => part(asked.replace('#', '')), querySelectorAll: () => [] },
  } as unknown as Menus;
  let heardCrew: (() => void) | undefined;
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
  return { desk, chosen, windows, asked, said, hold, type, part, clicks, heard: () => heardCrew?.() };
}
test('First Watch opens the carried item and leaves the bank and loadout alone', () => {
  const menu: OperationsMenu = { ...MENU, reviewOrdnance: true, brought: ['artillery', 'supply', 'gatling', 'boost'] };
  const before = JSON.stringify(menu);
  const { part, chosen, asked } = open(menu);
  assert.equal(part('opGear')['hidden'], false);
  assert.match(String(part('opDetail')['innerHTML']), /Artillery Strike/i);
  assert.deepEqual(asked(), []);
  assert.deepEqual(
    chosen.map((choice) => choice.kind),
    ['refit'],
    'only the existing hull preview',
  );
  assert.equal(JSON.stringify(menu), before);
  assert.equal(open().part('opGear')['hidden'], true);
});

test('the button buys once it is held to its end, once a hold, and answers when the game does', () => {
  const { desk, asked, said, hold } = open();
  desk.turn(-1);
  hold(0, BUY_MS / 2);
  assert.deepEqual([asked(), said()], [[], 'Hold until the bar fills.']);
  desk.frame(1000, true, true);
  for (const now of [1000 + BUY_MS, 1100 + BUY_MS, 1900 + BUY_MS]) desk.frame(now, false, true);
  assert.deepEqual(asked(), [{ kind: 'module', module: 0, level: 1 }]);
  desk.update({ ...MENU, modules: 1, bank: { ...MENU.bank, alloy: 10 } });
  assert.equal(said(), 'Bays I is fitted.');
});

test('a key held on the button buys, and one a Mac never says was let go does not', () => {
  const down = { key: 'Enter', type: 'keydown' },
    command = { key: 'Meta', type: 'keydown', metaKey: true };
  for (const [keys, bought] of [
    [[down], 1],
    [[down, { ...down, type: 'keyup' }], 0],
    [[down, command], 0],
    [[{ ...down, metaKey: true }], 0],
  ] as const) {
    const { desk, asked, part } = open();
    desk.turn(-1);
    let kept = 0;
    for (const key of keys)
      (part('opView')[key.type] as (event: unknown) => void)({
        ...{ ...key, repeat: false, preventDefault: () => kept++ },
        target: { closest: () => part('opBuy') },
      });
    for (const now of [0, BUY_MS, BUY_MS + 16]) desk.frame(now, false, false);
    assert.equal(asked().length, bought, JSON.stringify(keys));
    assert.equal(kept, keys.filter((key) => key.key === 'Enter').length, 'no press of its own follows');
  }
});

test('a press kept down buys one rank, however soon the game answers', () => {
  const menu = { ...MENU, modules: 63, bank: { ...MENU.bank, alloy: 30 } };
  const { desk, asked, part } = open(menu);
  desk.turn(1);
  part('opBuy')['focus'] = undefined;
  (desk as unknown as { menus: { page: { activeElement: unknown } } }).menus.page.activeElement = part('opBuy');
  desk.frame(0, true, true);
  for (const now of [BUY_MS, BUY_MS + 16, BUY_MS + 32]) desk.frame(now, false, true);
  desk.update({ ...menu, ordnance: { gatling: 2 } });
  for (let now = BUY_MS + 48; now < 9000; now += 100) desk.frame(now, false, true);
  assert.deepEqual(asked(), [{ kind: 'ordnance', id: 'gatling', rank: 2 }]);
});

test('a piece just unlocked is said with the place it goes down in, or is still to be given one', () => {
  for (const [brought, answer] of [
    [['flamethrower', 'supply', 'artillery', 'boost'], 'Flamethrower is yours. You bring it in place 1.'],
    [MENU.brought, 'Flamethrower is yours. Pick a place to bring it in.'],
  ] as const) {
    const { desk, asked, said, hold } = open({ ...MENU, modules: 0, ordnance: {}, bank: { ...MENU.bank, alloy: 15 } });
    desk.turn(1);
    hold(0, BUY_MS);
    assert.deepEqual(asked(), [{ kind: 'ordnance', id: 'flamethrower', rank: 1 }]);
    desk.update({ ...MENU, ordnance: { flamethrower: 1 }, brought });
    assert.equal(said(), answer);
  }
});

test('the desk explains the pack slot and sends only the valid replacement to the room', () => {
  const menu = { ...MENU, ordnance: { pack: 1 } };
  const { desk, asked, said, part } = open(menu);
  desk.turn(1);
  const press = part('opView')['press'] as (event: unknown) => void;
  press({ target: { closest: (query: string) => (query === '.opBring' ? null : { dataset: { ordnance: 'pack' } }) } });
  const bring = (place: number) =>
    press({ target: { closest: (query: string) => (query === '.opBring' ? { dataset: { place } } : null) } });
  bring(0);
  assert.deepEqual(asked(), []);
  assert.equal(said(), 'Swap packs in slot 4.');
  bring(3);
  assert.deepEqual(asked(), [{ kind: 'bring', place: 3, id: 'pack' }]);
  desk.update({ ...menu, brought: ['gatling', 'supply', 'artillery', 'pack'] });
  assert.equal(said(), 'Ordnance Pack is brought in place 4.');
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
  lost.desk.update({ ...MENU, modules: 1, bank: { ...MENU.bank, alloy: 10 } });
  assert.match(String(lost.part('opDetail')['innerHTML']), /Fitted/, 'and an answer that comes late is still shown');
  assert.equal(lost.said(), 'Bays I is fitted.', 'and said');
  const poor = open({ ...MENU, bank: { ...MENU.bank, alloy: LEVEL_ALLOY[0] - 1 } });
  poor.desk.turn(-1);
  poor.hold(0, BUY_MS * 2);
  assert.deepEqual(poor.asked(), []);
  const exact = open({ ...MENU, bank: { ...MENU.bank, alloy: LEVEL_ALLOY[0] } });
  exact.desk.turn(-1);
  exact.hold(0, BUY_MS);
  assert.deepEqual(exact.asked(), [{ kind: 'module', module: 0, level: 1 }]);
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
  assert.deepEqual(saving.asked(), [{ kind: 'commission', name: 'Far Meridian', livery: 6, interior: 9 }]);
  saving.desk.update({ ...MENU, name: 'Far Meridian', livery: 6 });
  assert.equal(saving.said(), 'Your vessel is saved.');
  saving.desk.back();
  assert.deepEqual(saving.asked().at(-1), { kind: 'resume' });
  assert.ok(part('opDetail')['innerHTML']);
});

test('the ship is shown as it is tried, in a window handed over once and taken back as the screen closes', () => {
  const { desk, chosen, windows, type } = open({ ...MENU, modules: 1 });
  type('Rook');
  const paint = { kind: 'refit', vessel: 'Rook', livery: 6, interior: 9 } as const;
  assert.deepEqual(chosen.at(-1), { ...paint, part: 'ship', modules: 1 });
  desk.turn(-1);
  assert.deepEqual(chosen.at(-1), { ...paint, part: 'bays', modules: 2 }, 'with the level picked, and the paint kept');
  desk.dispose();
  assert.deepEqual(windows, [{ canvas: 'canvas', width: 1440, height: 432 }, null]);
});

test('online, a purchase is fitted once the room has it, and one the room never got is said to be unsure', () => {
  const { desk, said, hold } = open();
  desk.turn(-1);
  hold(0, BUY_MS);
  const guessed = { ...MENU, modules: 1, bank: { ...MENU.bank, alloy: 10 } };
  desk.update({ ...guessed, settled: false });
  assert.doesNotMatch(String(said()), /fitted/, 'the game here only guesses it');
  desk.frame(BUY_MS + 7000, false, false);
  assert.equal(said(), 'The connection dropped, so this may not be saved.');
  desk.update({ ...guessed, settled: true });
  assert.equal(said(), 'Bays I is fitted.');
});

test('a name is unsaved from its first letter, however soon the player leaves', () => {
  const { desk, part, asked, said } = open();
  part('hullName')['value'] = 'Rook';
  (part('hullName')['oninput'] as () => void)();
  desk.back();
  assert.deepEqual([asked(), said()], [[], 'Leave again to drop your unsaved changes.']);
});

test('the head shows the Credits left, a dash until the crew is known, and what the crew buys meanwhile', () => {
  const kept = new Map<string, string>();
  const bank = { credits: 426, alloy: 17 };
  const crew = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  syncCrew(
    crew,
    { alias: 'Rook', faction: 'Dorset', earned: 426, survivor: { seed: 9, points: 14, kills: 3 } },
    20_000 * 86_400_000,
  );
  let said = false;
  const unsaid = () => {
    if (said) return crew();
    throw Error('not said yet');
  };
  const { desk, part, heard } = open({ ...MENU, online: true, bank }, unsaid);
  const head = () => String(part('header')['innerHTML']);
  assert.match(head(), /aria-label="Unavailable">—<\/span><\/b>\s*<small>Credits/);
  assert.doesNotMatch(head(), /426/);
  said = true;
  heard();
  assert.match(head(), /426/);
  const { revision, items } = marketDesk(crew, 'Rook', 'Dorset', 20_000 * 86_400_000);
  const key = marketKey(items.find(({ owned, item }) => !owned && item.kind === 'throwable')!.item);
  marketDesk(crew, 'Rook', 'Dorset', 20_000 * 86_400_000, { revision, key });
  heard();
  assert.match(head(), /126/, 'after paying for the Frag pouch');
  desk.dispose();
});

test('changing the inside shows it, changing the hull shows that again, and both are saved in one', () => {
  const { desk, chosen, asked, clicks, part, said } = open();
  const shown = () => {
    const last = chosen.findLast(({ kind }) => kind === 'refit');
    return last?.kind === 'refit' && [last.part, last.livery, last.interior];
  };
  assert.deepEqual(shown(), ['ship', 5, 9]);
  clicks.get('pick-interior3')!();
  assert.deepEqual(shown(), ['inside', 5, 11]);
  clicks.get('rfinish')!();
  assert.deepEqual(shown(), ['inside', 5, 19]);
  clicks.get('pick-livery0')!();
  assert.deepEqual(shown(), ['ship', 0, 19]);
  (part('registry')['onsubmit'] as (event: unknown) => void)({ preventDefault() {} });
  assert.deepEqual(asked(), [{ kind: 'commission', name: 'Night Watch', livery: 0, interior: 19 }]);
  desk.update({ ...MENU, livery: 0 });
  assert.notEqual(said(), 'Your vessel is saved.', 'not until the inside is in too');
  desk.update({ ...MENU, livery: 0, interior: 19 });
  assert.equal(said(), 'Your vessel is saved.');
});

test('a guided visit survives live room updates and points to the selected prerequisite without spending', () => {
  const first = { ...MENU, online: true, brought: ['artillery', 'supply', 'gatling', 'boost'] };
  const { desk, asked, part, chosen } = open({ ...first, reviewOrdnance: true });
  const detail = () => String(part('opDetail')['innerHTML']) + String(part('opAdvice')['innerHTML']);
  assert.match(detail(), /First Watch.*Slot 1 equipped/);
  desk.update({ ...first, pad: true });
  assert.deepEqual(part('pause')['dataset'], { by: 'pad' });
  assert.match(detail(), /First Watch/);
  desk.update({ ...first, brought: ['gatling', 'supply', 'artillery', 'boost'] });
  assert.match(detail(), /First Watch.*Slot 3 equipped/);
  desk.turn(1);
  assert.match(detail(), /<h2>Bridge I<.*Rank 2.*Buy each rank in Ordnance.*To pack/);
  const preview = chosen.at(-1);
  assert.ok(preview?.kind === 'refit' && preview.part === 'bridge');
  assert.deepEqual(asked(), []);
  desk.turn(-1);
  assert.match(detail(), /First Watch.*Slot 3 equipped/);
  desk.dispose();
  const regular = open(first);
  regular.desk.turn(1);
  assert.doesNotMatch(String(regular.part('opAdvice')['innerHTML']), /First Watch/);
  regular.desk.dispose();
});
