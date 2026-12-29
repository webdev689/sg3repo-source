import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HoldGate, HoldState } from '../../rules/operation.ts';
import { holdHint, holdOrders, holdPins } from './holdHud.ts';

const gate = (x: number, z: number, diff: Partial<HoldGate> = {}): HoldGate => ({
  ...{ x, z, outX: 1, outZ: 0, inner: true, bars: 'open', hp: 420, full: 420, struck: null, called: null },
  ...diff,
});
const exit = { x: 90, z: 0, radius: 4, phase: 'locked', clock: 0, span: 0 } as const;
const state = (diff: Partial<HoldState> = {}): HoldState => ({
  ...{ phase: 'ready', t: 5, clock: 55, span: 60, waves: 0, use: null, outcome: null, exit },
  core: { x: 0, z: 0, hp: 505, full: 1000, struck: null },
  gates: [gate(40, 0), gate(-38, 0)],
  finds: [],
  ...diff,
});
const at = (x: number, hold: HoldState) => ({ p: { x, z: 0 }, hold });
const ways = (x: number, hold: HoldState) =>
  holdPins(at(x, hold)).map(({ bearing, distance, focus, threat }) => [Math.sign(bearing), distance, focus, threat]);

test('while there is time the compass points at the nearest open gate, and at the machine once away from it', () => {
  assert.deepEqual(ways(5, state()), [[1, 35, false, undefined]]);
  assert.deepEqual(ways(20, state()), [
    [1, 20, false, undefined],
    [-1, 20, false, undefined],
  ]);
});

test('a gate under attack comes first, and is let go of once it is quiet', () => {
  const called = (t: number) => state({ phase: 'held', t, gates: [gate(40, 0), gate(-38, 0, { called: 60 })] });
  assert.deepEqual(ways(5, called(70)), [[-1, 43, false, 'contact']]);
  assert.deepEqual(ways(5, called(73)), []);
  assert.deepEqual(
    holdOrders(at(5, called(70)), 'E')[1].map(({ title, hint }) => [title, hint]),
    [
      ['Inner gate', 'Under attack'],
      ['Machine', '51% left'],
    ],
  );
});

test('once the way out is open it is the only place to go, and over, there is none', () => {
  const done = (phase: HoldState['exit']['phase']) => state({ phase: 'done', exit: { ...exit, phase } });
  assert.deepEqual(ways(0, done('ready')), [[1, 90, true, undefined]]);
  assert.equal(holdOrders(at(0, done('ready')), 'E')[1][0]!.hint, 'Ready to call');
  assert.equal(holdOrders(at(0, done('arriving')), 'E')[1][0]!.hint, 'Called');
  assert.deepEqual(holdHint(at(0, done('closing')), 'E'), ['Get inside the ring']);
  assert.equal(holdHint(at(88, done('closing')), 'E'), undefined);
  assert.deepEqual(ways(0, state({ outcome: 'out' })), []);
});

test('the prompt names what use does here, and how far it has been held', () => {
  const offered = state({ use: { does: 'shut', held: 0.3, seconds: 1.2 } });
  assert.deepEqual(holdHint(at(38, offered), 'A'), ['A   Hold · Shut gate', { progress: 0.25 }]);
  assert.equal(holdHint({ p: { x: 0, z: 0 } }, 'E'), undefined);
  const finds = [
    { kind: 'shards', count: 10, x: 9, z: 0, taken: null },
    { kind: 'alloy', count: 2, x: 1, z: 0, taken: null },
    { kind: 'alloy', count: 2, x: 0, z: 0, taken: 3 },
  ] as const;
  const take = state({
    use: { does: 'take', held: 0.1, seconds: 0.4 },
    finds,
    cargo: {
      pad: 0,
      opened: 1,
      revision: 2,
      pack: { width: 5, height: 5, items: [{ kind: 'alloy', id: 'field-a', x: 0, y: 0, count: 2, tier: 0 }] },
    },
  });
  assert.deepEqual(holdHint(at(0, take), 'E'), ['E   Hold · Mine Alloy ore', { progress: 0.25 }]);
  assert.equal(holdOrders(at(0, take), 'E')[3], 'Found: 2 Alloy', 'and the wrist counts what this soldier packed');
});

test('mounted instructions never ask someone to work a gate or call the transmat from a seat', () => {
  const ride = { id: 7, chair: 'wheel', orbit: 0, tilt: [-1, 1], stuck: 0 } as const;
  const ready = at(0, state({ phase: 'done', exit: { ...exit, phase: 'ready' } }));
  for (const use of ['Use', 'A', 'E']) {
    assert.match(holdOrders({ ...at(0, state()), ride }, use)[2], /Get out.*gate/);
    assert.match(holdOrders({ ...ready, ride }, use)[2], /Get out.*transmat/);
    assert.ok(holdOrders(ready, use)[2].startsWith(use));
  }
});

test('emergency power and kit work use the live offer, use binding and shared supply on the wrist', () => {
  for (const key of ['Use', 'A', 'E']) {
    for (const [does, shown] of [
      ['shield', 'Power machine shield'],
      ['grid', 'Power all gates'],
      ['brace', 'Reinforce gate'],
      ['repair', 'Repair gate'],
      ['rebuild', 'Rebuild open gate'],
      ['patch', 'Repair machine'],
    ] as const) {
      const offered = state({ use: { does, held: 1, seconds: 4 }, fort: { kits: 3, power: 'standby' } });
      const prompt = holdHint(at(4, offered), key);
      assert.ok(prompt?.[0].startsWith(key + '   Hold · ' + shown));
      assert.deepEqual(prompt?.[1], { progress: 0.25 });
      assert.match(holdOrders(at(4, offered), key)[3], /Power the shield at the machine, or the gates at a gate end/);
    }
    const linked = state({ phase: 'held', fort: { kits: 5, power: 'both' } });
    assert.match(holdOrders(at(4, linked), key)[3], /shield and gates both on · 5 kits/);
    const spent = state({ phase: 'held', fort: { kits: 0, power: 'gates' } });
    assert.doesNotMatch(holdOrders(at(4, spent), key)[2], /Repair/);
    assert.match(holdOrders(at(4, spent), key)[3], /Gates powered · 0 kits/);
  }
});

test('the breaker points back to the machine even with no kits and never blocks extraction', () => {
  const outage = state({
    phase: 'held',
    fort: { power: 'gates', kits: 0, outage: 22 },
    use: { does: 'reset', held: 2, seconds: 3 },
  });
  const orders = holdOrders(at(4, outage), 'Use');
  assert.deepEqual(ways(25, outage), [[-1, 25, true, undefined]]);
  assert.match(orders[0], /Power lost/);
  assert.match(orders[2], /Reset the breaker/);
  assert.match(holdHint(at(4, outage), 'A')![0], /no kit/);
  const ready = { ...outage, exit: { ...exit, phase: 'ready' as const } };
  assert.equal(holdOrders(at(4, ready), 'E')[1][0]!.hint, 'Ready to call');
});
