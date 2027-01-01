import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layout } from './conquestBars.ts';
import { nextOrder } from './conquestHud.ts';
import { chart } from './conquestJourneyForTests.ts';
import { drawMenus } from './conquestMenus.ts';
import { refusal, type ChartState, type Paint, type UnionOrders } from './conquestTypes.ts';

function aboard(rank: Partial<UnionOrders> = {}) {
  const sent: unknown[] = [];
  const union: UnionOrders = {
    ...{ name: 'Lake Patrol', tag: 'LAKE', home: 'raum', rally: '', officer: true },
    ships: [{ name: 'Night Ledger', tag: 'NITE', planet: 'tern', crew: 3 }],
    sending: () => false,
    send: (order) => void sent.push(order),
    ...rank,
  };
  const journey = chart();
  journey.state.union = union;
  return { ...journey, sent, union };
}

/** What the panel says and offers, every word inside it and every button at least a finger high. */
function panel(state: ChartState, width = 1280, height = 720) {
  const words: string[] = [];
  const offered: string[] = [];
  const ends = new Map<string, number>();
  const { brief } = layout(width, height);
  const skip = () => undefined;
  const ui: Paint = {
    width: (value, size) => value.length * size * 0.6,
    ...{ rect: skip, gradient: skip, line: skip, triangle: skip, circle: skip, glow: skip, image: skip },
    ...{ planet: skip, sun: skip, polygon: skip, clip: skip },
    text: (value, x, _down, size, _ink, face, align, limit) => {
      words.push(value);
      assert.equal(/^\d/.test(value) ? 'mono' : 'number', /^\d/.test(value) ? face : 'number', value);
      const wide = Math.min(limit ?? Infinity, value.length * size * 0.6);
      const left = align === 'right' ? x - wide : align === 'center' ? x - wide / 2 : x;
      assert.ok(left >= brief.x - 1 && left + wide <= brief.x + brief.w + 1, `${value} at ${width} by ${height}`);
    },
    hit: (id: string, ...[, y, , h]: number[]) => {
      if (!id.startsWith('dir-union-')) return;
      offered.push(id);
      ends.set(id, y! + h!);
      assert.ok(h! >= 44, id);
    },
  };
  drawMenus(ui, state, width, height);
  return { words, offered, hidden: (id: string) => ends.get(id)! > brief.y + brief.h };
}

test("the Union's panel tells its home port, its rally and the frigates over the planet in view", () => {
  for (const [width, height] of [
    [568, 320],
    [390, 844],
    [844, 390],
    [1180, 820],
    [1280, 720],
    [2560, 1080],
  ] as const) {
    const { state, activate } = aboard({ rally: 'umbra' });
    activate('cell-tern', 'union');
    assert.equal(state.modal, 'union');
    const { words } = panel(state, width, height);
    for (const word of ['raum', 'umbra', 'Night Ledger [NITE]', '3 aboard', 'Make home port', 'Call rally'])
      assert.ok(words.includes(word), `${word} at ${width} by ${height}: ${words.join(', ')}`);
  }
});

test('an order goes on its second press, for the planet it was asked of', () => {
  const { state, activate, sent } = aboard();
  activate('cell-tern', 'union', 'dir-union-rally');
  assert.deepEqual(sent, []);
  assert.ok(panel(state).words.join(' ').includes('Call Union members and allies to tern for three days?'));
  activate('dir-union-home');
  assert.deepEqual(sent, [], 'another order asks anew');
  activate('dir-union-rally');
  activate('dir-union-rally');
  assert.deepEqual(sent, [{ type: 'rally', planet: 'tern' }]);
  activate('dir-union-home', 'dir-close', 'union', 'dir-union-home');
  assert.equal(sent.length, 1, 'a closed panel forgets what it asked');
});

test('the keys open the panel, choose an order and give it, and only leave the panel on the way out', () => {
  const { state, navigation, activate, keys, sent } = aboard();
  activate('cell-tern');
  keys('u');
  assert.equal(state.modal, 'union');
  keys('ArrowDown', 'Enter', 'Enter');
  assert.deepEqual(sent, [{ type: 'rally', planet: 'tern' }]);
  keys('ArrowUp', 'Enter');
  assert.equal(state.asking, 'home/tern');
  keys('Escape');
  assert.deepEqual([state.modal, navigation.closed], ['', false]);
});

test('an order chosen or asked below the fold of a short screen comes into view, by key and by finger', () => {
  const { state, activate, keys } = aboard();
  activate('cell-tern', 'union');
  const seen = () => panel(state, 568, 320);
  assert.ok(seen().hidden('dir-union-rally'));
  assert.equal(state.scroll, 0, 'the panel opens at its top');
  for (const press of ['ArrowDown', 'Enter']) {
    keys(press);
    seen();
    assert.ok(!seen().hidden('dir-union-rally'), press);
  }
  activate('dir-close', 'union');
  seen();
  state.touched = true;
  activate('dir-union-home');
  seen();
  assert.ok(!seen().hidden('dir-union-home'));
});

test('a member, a guest and an order under way have nothing to press, and the home port needs no second order', () => {
  for (const [rank, words] of [
    [{ officer: false }, 'Only Union officers give orders here.'],
    [{ sending: () => true }, 'Sending order…'],
  ] as const) {
    const { state, activate, keys, sent } = aboard(rank);
    activate('cell-tern', 'union', 'dir-union-home', 'dir-union-home');
    keys('Enter', 'Enter');
    const shown = panel(state);
    assert.ok(shown.words.includes(words));
    assert.deepEqual([shown.offered, sent], [[], []]);
  }
  const { state, activate } = aboard({ home: 'tern' });
  activate('cell-tern', 'union');
  assert.deepEqual(panel(state).offered, ['dir-union-rally']);
});

test("the vessel's map has no Union panel, and a frigate's sends nobody to a mission", () => {
  const plain = chart();
  plain.activate('union');
  plain.keys('u');
  assert.equal(plain.state.modal, '');
  const { state, activate } = aboard();
  activate('cell-tern');
  state.at = state.world;
  activate('open-planet', 'zone-' + state.world.regions[0]!.id);
  state.level = 3;
  state.chosen = { at: state.world.regions[0]!.id } as NonNullable<ChartState['chosen']>;
  assert.equal(refusal(state), 'Plan missions on your vessel');
  state.at = state.data.worlds[0]!;
  state.level = 2;
  state.guest = true;
  assert.ok(JSON.stringify(nextOrder(state)).includes('Only Union officers warp'));
});
