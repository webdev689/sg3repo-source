import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent } from '../platform/input.ts';
import type { MissionAct } from '../rules/input.ts';
import type { Fall, SquadState } from '../rules/squad.ts';
import { squadLayout } from '../mission/scene/squadHud.ts';
import { controls, hear } from './controls.ts';
import { key, padOf, painted, pointer, shellAt, VIEW } from './shellForTests.ts';
import type { FieldRun } from './menuState.ts';

const hold = { phase: 'ready', core: { x: 0, z: 0 }, exit: { phase: 'locked' }, gates: [] } as unknown as NonNullable<
  FieldRun['hold']
>;
const down: Fall = { state: 'down', age: 1, by: null };
function squadOf(falls: (Fall | null)[] = [], charges = 3): SquadState {
  const mates = [1, 2, 3].map((slot) => ({ slot, p: { x: slot, z: 0 }, fall: falls[slot] ?? null, out: false }));
  return { me: 0, fall: falls[0] ?? null, charges, given: 3, pointed: null, said: null, aid: null, mates } as never;
}
/** A shell on a mission with three squadmates, and what a tick of it asks of the rules. */
function withSquad(squad = squadOf(), fields: Partial<FieldRun> = {}) {
  const { shell } = shellAt('breach', { hold, squad, ...fields });
  const send = (...events: InputEvent[]) => hear(shell, events, VIEW);
  const tick = (pad: ReturnType<typeof padOf> | null = null) => ({ ...controls(shell, pad), ...shell.take() });
  return { shell, send, tick, asked: (pad?: ReturnType<typeof padOf>) => tick(pad).acts };
}
const orders: MissionAct[] = ['follow', 'holdPosition', 'regroup', 'revive'];

test('each order is given with the key held and its number, once, and the number does nothing else', () => {
  for (const [n, order] of orders.entries()) {
    const { shell, send, asked } = withSquad();
    send(key('t'));
    assert.ok(shell.orders.open);
    send(key(String(n + 1)));
    assert.deepEqual(asked(), [order]);
    assert.ok(!shell.orders.open, 'the list shuts once the order is given');
    send(key('1', false), key('1'));
    assert.equal(asked(), undefined, 'a second number under the same hold neither orders nor changes the gun');
    send(key('t', false), key('1', false), key('1'));
    assert.deepEqual(asked(), ['primary'], 'the numbers are the guns again');
  }
});

test('a soldier can fire with the orders open, and a call to the vessel and an order are never open at once', () => {
  const { shell, send, tick } = withSquad();
  send(key('t'), key('j'));
  assert.equal(tick().fire, true);
  send(key('q'));
  assert.ok(shell.orders.open && !shell.orbitalsOpen);
});

test('a controller gives orders with the pad held down and a face button, which then does nothing of its own', () => {
  const { shell, asked } = withSquad();
  assert.equal(asked(padOf([13])), undefined);
  assert.ok(shell.orders.open);
  assert.deepEqual(asked(padOf([13, 2])), ['regroup']);
  assert.equal(asked(padOf([13])), undefined);
  assert.equal(asked(padOf([13, 2])), undefined, 'X reloads nothing while the pad is held');
  asked(padOf());
  assert.deepEqual(asked(padOf([2])), ['reload']);
});

test('a finger opens the orders by their tab, gives one, and shuts them by the tab again', () => {
  const { shell, send, asked } = withSquad();
  shell.touchMode = true;
  painted(shell);
  const layout = squadLayout({ l: 0, r: 0, t: 0, b: 0, x: 0, y: 0, w: 768, h: 432 }, true, 3);
  const touch = (x: number, y: number) => send(pointer('down', 'touch', x, y), pointer('up', 'touch', x, y));
  touch(layout.left + 10, layout.tab + 10);
  assert.ok(shell.orders.open);
  touch(layout.left + layout.half + 20, layout.list + 10);
  assert.deepEqual(asked(), ['holdPosition']);
  assert.ok(!shell.orders.open);
  touch(layout.left + 10, layout.tab + 10);
  touch(layout.left + 10, layout.tab + 10);
  assert.ok(!shell.orders.open);
  assert.equal(asked(), undefined);
});

test('nobody gives orders who has nobody to give them to, or who is on the ground', () => {
  for (const { shell, send, asked } of [
    withSquad(undefined, { squad: { ...squadOf(), mates: [] } }),
    withSquad(squadOf([down])),
  ]) {
    send(key('t'), key('3'));
    assert.ok(!shell.orders.open);
    assert.equal(asked(), undefined);
  }
});

test('in Last Stand the numbers choose who the player goes on as, among those still standing', () => {
  const last = squadOf([down, null, down], 0);
  const byKey = withSquad(last);
  byKey.send(key('2'));
  assert.deepEqual(byKey.asked(), [{ take: 3 }], 'the second of those standing is on the fourth pad');
  assert.deepEqual(withSquad(last).asked(padOf([0])), [{ take: 1 }]);
  const none = withSquad(last);
  none.send(key('3'));
  assert.equal(none.asked(), undefined);
  const revives = withSquad(squadOf([down, null, down], 1));
  revives.send(key('1'));
  assert.notDeepEqual(revives.asked(), [{ take: 1 }], 'while a revive is left somebody comes instead');
});
