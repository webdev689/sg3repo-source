import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent } from '../platform/input.ts';
import type { MissionAct } from '../rules/input.ts';
import type { Fall, SquadState } from '../rules/squad.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { orbitalLayout } from '../mission/scene/quickOrbitals.ts';
import { squadLayout } from '../mission/scene/squadHud.ts';
import { controls, hear } from './controls.ts';
import { key, KIT, padOf, painted, pointer, shellAt, VIEW } from './shellForTests.ts';
import { pausedOf, type FieldRun } from './menuState.ts';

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
const orders: MissionAct[] = [
  'follow',
  'holdPosition',
  'regroup',
  'revive',
  'moveHold',
  'focusFire',
  'requestSupport',
  'evacuate',
];
const pack: Partial<FieldRun> = {
  brought: [{ slot: 13, id: 'pack', ready: true, wait: 0 }],
  gun: 'Lobber',
  ammo: { Lobber: 1 },
  heavy: { spares: 0, pack: 2 },
  support: {
    available: [false, true, true, true],
    selected: 0,
    cooldown: [0, 0, 0, 0],
    strikes: 1,
    flight: null,
    crate: null,
    impact: null,
    target: null,
  },
};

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
  const { shell, send, tick, asked } = withSquad(undefined, pack);
  send(key('t'), key('j'));
  assert.equal(tick().fire, true);
  send(key('q'));
  assert.ok(shell.orders.open && !shell.orbitalsOpen);
  send(key('q', false), key('t', false));
  assert.equal(asked(), undefined, 'a competing shortcut cancels a tap');
  send(key('q'), key('t'));
  assert.ok(shell.orbitalsOpen && !shell.orders.open);
  send(key('t', false), key('q', false));
  assert.equal(asked(), undefined);
  assert.ok(shell.orbitalsOpen);
  send(key('q'), key('q', false));
  assert.equal(asked(), undefined);
  asked(padOf([13]));
  assert.deepEqual(asked(padOf([13, 12, 1])), ['holdPosition']);
  assert.ok(!shell.orbitalsOpen);
  assert.equal(asked(padOf()), undefined);
});

test('going down with Orbitals toggled frees the squad controls on the same stage', () => {
  const { shell, send } = withSquad(undefined, pack);
  send(key('q'), key('q', false));
  assert.deepEqual(shell.take(), { orbitals: true });
  shell.stepped({ ...shell.run!, squad: { ...squadOf(), fall: down } }, []);
  assert.deepEqual(shell.take(), {});
  assert.equal(shell.quick.active, false);
});

test('losing the last standing recruit releases an open touch tab and its shortcuts', () => {
  const { shell, send, asked } = withSquad(undefined, pack);
  shell.touchMode = true;
  painted(shell);
  send(pointer('down', 'touch', 24, 133), pointer('up', 'touch', 24, 133));
  assert.ok(shell.orders.open);
  shell.stepped({ ...shell.run!, squad: squadOf([null, down, down, down]) }, []);
  assert.ok(!shell.orders.active);
  assert.equal(asked(), undefined);
  send(key('q'));
  assert.ok(shell.orbitalsOpen);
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
  const { shell, send, asked } = withSquad(undefined, pack);
  shell.touchMode = true;
  painted(shell);
  const edge = { l: 0, r: 0, t: 0, b: 0, x: 0, y: 0, w: 768, h: 432 };
  const layout = squadLayout(edge, true, 3);
  const orbital = orbitalLayout(edge, true, [13]);
  const touch = (x: number, y: number) => send(pointer('down', 'touch', x, y), pointer('up', 'touch', x, y));
  touch(layout.left + 10, layout.tab + 10);
  assert.ok(shell.orders.open);
  touch(orbital.right - 10, orbital.top + 10);
  assert.ok(shell.orders.open && !shell.orbitalsOpen);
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

test('pause keeps aid for other players and shows orders only for the local commander’s own crew', () => {
  const squad = squadOf();
  const commander = { ...squad.mates[0]!, seat: 1 };
  const crew = squad.mates[1]!;
  for (const [mates, owner, canOrder] of [
    [[commander], 1, false],
    [[commander, crew], 1, false],
    [[commander, crew], 0, true],
  ] as const) {
    const company = { seat: 0, names: ['One', 'Two'], owners: [0, 1, owner], level: 1 };
    const { shell, send, asked } = withSquad({ ...squad, mates }, { ...pack, company, context: 'deployment' });
    const run = shell.run!;
    const pause = pausedOf(KIT, run, run.profile, { touch: false, pad: false });
    assert.ok(pause.squad);
    assert.equal(pause.canOrder, canOrder);
    send(key('t'));
    assert.equal(shell.orders.open, canOrder);
    assert.deepEqual(asked(), canOrder ? undefined : ['refill']);
  }
});

test('visiting commanders on local pads leave refill and Last Stand available without squad orders', () => {
  const company = { seat: 0, names: ['One'], owners: [0, 0, 0, 0], relief: [1, 2, 3], level: 1 };
  const { shell, send, asked } = withSquad(undefined, { ...pack, company, context: 'deployment' });
  const run = shell.run!;
  const pause = pausedOf(KIT, run, run.profile, { touch: false, pad: false });
  assert.ok(pause.squad && !pause.canOrder);
  send(key('t'));
  assert.ok(!shell.orders.active);
  assert.deepEqual(asked(), ['refill']);
  send(key('t', false));
  assert.deepEqual(asked(padOf([13])), ['refill']);
  assert.ok(!shell.orders.active);
  assert.equal(asked(padOf()), undefined);
  shell.stepped({ ...run, squad: squadOf([down], 0) }, []);
  send(key('1'));
  assert.deepEqual(asked(), [{ take: 1 }]);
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

test('a deliberate lift never spends a revive, takes a pickup or starts a held interaction', () => {
  const squad: SquadState = { ...squadOf([null, down]), aid: { does: 'revive', slot: 1, held: 0, seconds: 3 } };
  const keyboard = withSquad(squad);
  keyboard.send(pointer('down', 'mouse', 300, 130, 2), key('e'));
  const lifted = keyboard.tick();
  assert.deepEqual(lifted.acts, ['carry']);
  assert.ok(!lifted.interact);
  const controller = withSquad(squad);
  assert.deepEqual(controller.asked(padOf([0, 6])), ['carry']);
  assert.deepEqual(controller.asked(padOf([0, 6])), undefined);
  const touch = withSquad(squad);
  touch.shell.touchMode = true;
  painted(touch.shell);
  const [x, y] = spot(touchButtons().find(([name]) => name === 'CARRY')!);
  touch.send(pointer('down', 'touch', x, y), pointer('up', 'touch', x, y));
  assert.deepEqual(touch.asked(), ['carry']);
  const normal = withSquad(squad);
  normal.send(key('e'));
  const held = normal.tick();
  assert.equal(held.interact, true);
  assert.equal(held.acts, undefined);
  normal.send(key('e', false));
  assert.ok(!normal.tick().interact);
  const empty = withSquad({ ...squad, charges: 0, aid: { ...squad.aid!, does: 'carry', seconds: 0 } });
  empty.send(key('e'));
  assert.deepEqual(empty.asked(), ['carry']);
});

test('RB with squad orders selects the second group once, without grenades or face button actions', () => {
  for (let i = 0; i < 4; i++) {
    const { asked } = withSquad();
    assert.equal(asked(padOf([13, 5])), undefined);
    assert.deepEqual(asked(padOf([13, 5, i])), [orders[i + 4]]);
    assert.equal(asked(padOf([13, 5, i])), undefined);
    assert.equal(asked(padOf([13])), undefined);
    assert.equal(asked(padOf()), undefined);
  }
});

test('a set-down press released between ticks queues exactly once on every input', () => {
  const carried: Fall = { ...down, state: 'carry', by: 0 };
  const squad: SquadState = { ...squadOf([null, carried]), aid: { does: 'lower', slot: 1, held: 0, seconds: 0 } };
  const keyboard = withSquad(squad);
  keyboard.send(key('e'), key('e', false));
  const tick = keyboard.tick();
  assert.deepEqual(tick.acts, ['setDown']);
  assert.ok(!tick.interact);
  assert.equal(keyboard.asked(), undefined);
  const controller = withSquad(squad);
  assert.deepEqual(controller.asked(padOf([0])), ['setDown']);
  assert.equal(controller.asked(padOf([0])), undefined);
  const touch = withSquad(squad);
  touch.shell.touchMode = true;
  painted(touch.shell);
  assert.ok(!touchButtons().some(([name]) => name === 'CARRY'));
  const [x, y] = spot(touchButtons().find(([name]) => name === 'USE')!);
  touch.send(pointer('down', 'touch', x, y), pointer('up', 'touch', x, y));
  assert.deepEqual(touch.asked(), ['setDown']);
});

test('an unused order modifier never consumes pack ammo, throws a frag or presses Use', () => {
  for (const squad of [squadOf(), squadOf([null, down, down, down])]) {
    const { tick, asked } = withSquad(squad, pack);
    const pressed = tick(padOf([13, 5]));
    assert.equal(pressed.acts, undefined);
    assert.equal(asked(padOf()), undefined);
  }
  const { tick, shell } = withSquad(squadOf([null, down, down, down]), pack);
  const input = tick(padOf([13, 5, 0]));
  assert.ok(!shell.orders.open && !input.interact);
  assert.equal(input.acts, undefined);
});

test('T and D-pad down refill once on release with orders available, never after an order', () => {
  const { shell, send, asked } = withSquad(undefined, pack);
  send(key('t'));
  assert.equal(asked(), undefined);
  shell.run = { ...shell.run!, t: 3.2 };
  send(key('t', false));
  assert.deepEqual(asked(), ['refill']);
  send(key('t'), key('1'), key('t', false));
  assert.deepEqual(asked(), ['follow']);
  assert.equal(asked(padOf([13])), undefined);
  assert.deepEqual(asked(padOf()), ['refill']);
  assert.deepEqual(asked(padOf([13, 2])), ['regroup']);
  assert.equal(asked(padOf()), undefined);
});

test('holding orders to read them and letting go never uses the pack', () => {
  const { shell, send, asked } = withSquad(undefined, pack);
  send(key('t'));
  shell.run = { ...shell.run!, t: 3.26 };
  send(key('t', false));
  assert.equal(asked(), undefined);
  assert.ok(!shell.orders.active);
  asked(padOf([13]));
  shell.run = { ...shell.run, t: 4 };
  assert.equal(asked(padOf()), undefined);
  assert.ok(!shell.orders.active);
  send(key('t'), key('9'), key('t', false));
  assert.equal(asked(), undefined, 'a missed number was still an attempt to order');
  send(key('t'), key('t', true, true), key('t', false));
  assert.equal(asked(), undefined, 'a repeating key is held even if the room has not advanced');
});

test('a held Down on reconnect needs a release before another tap, unlike a first press', () => {
  const { shell, asked } = withSquad(undefined, pack);
  assert.equal(asked(padOf([13])), undefined);
  assert.ok(shell.orders.open);
  assert.equal(asked(), undefined);
  assert.ok(!shell.orders.active);
  assert.deepEqual(shell.bindings, [], 'the disconnected pad holds no vehicle controls');
  assert.equal(asked(), undefined);
  assert.equal(asked(padOf([13])), undefined);
  assert.ok(!shell.orders.active);
  assert.equal(asked(padOf()), undefined);
  assert.equal(asked(padOf([13])), undefined);
  assert.deepEqual(asked(padOf()), ['refill']);
});

test('a pause or scene change cancels a pending refill even if play resumes before keyup', () => {
  for (const interrupt of [{ paused: true }, { step: 'siege' }, { dead: true }] as const) {
    const { shell, send, asked } = withSquad(undefined, pack);
    const run = shell.run!;
    send(key('t'));
    shell.stepped({ ...run, ...interrupt }, []);
    shell.stepped(run, []);
    send(key('t', false));
    assert.equal(asked(), undefined);
  }
  const { asked } = withSquad(undefined, pack);
  asked(padOf([13]));
  assert.deepEqual(asked(padOf([9])), ['pause'], 'Start at the same time as release wins');
});

test('FILL bypasses orders and soldiers without orders refill on press', () => {
  const { shell, send, asked } = withSquad(undefined, pack);
  shell.touchMode = true;
  painted(shell);
  const [x, y] = spot(touchButtons().find(([label]) => label === 'FILL')!);
  send(pointer('down', 'touch', x, y), pointer('up', 'touch', x, y));
  assert.deepEqual(asked(), ['refill']);
  assert.ok(!shell.orders.open);
  const solo = withSquad({ ...squadOf(), mates: [] }, pack);
  solo.send(key('t'));
  assert.deepEqual(solo.asked(), ['refill']);
  solo.send(key('t', false));
  assert.equal(solo.asked(), undefined);
  assert.deepEqual(solo.asked(padOf([13])), ['refill']);
  assert.equal(solo.asked(padOf()), undefined);
});

test('losing focus, disconnecting or losing eligibility cancels the pending refill', () => {
  const { shell, send, asked } = withSquad(undefined, pack);
  for (const cancel of [{ kind: 'blur' }, { kind: 'lock', held: false }, key('meta', false)] as const) {
    send(key('t'), cancel, key('t', false));
    assert.equal(asked(), undefined);
  }
  asked(padOf([13]));
  assert.equal(asked(), undefined);
  assert.equal(asked(padOf()), undefined);
  send(key('t'));
  shell.run = { ...shell.run!, heavy: { pack: 2, spares: 2 } };
  send(key('t', false), key('t'));
  shell.run = { ...shell.run, ...pack };
  send(key('t', false));
  assert.equal(asked(), undefined);
});

test('custom squad holds own the number row and release before its movement shortcut returns', () => {
  const { shell, send, tick } = withSquad();
  shell.prefs = { ...shell.prefs, customKeys: { standard: { orders: 'L', forward: '1', primary: 'W' } } };
  send(key('t'), key('t', false));
  assert.ok(!shell.orders.open);
  send(key('l'), key('w'), key('w', false));
  assert.ok(shell.orders.open);
  send(key('1'));
  const given = tick();
  assert.deepEqual(given.acts, ['follow']);
  assert.equal(given.z, 0);
  send(key('l', false), key('1', false), key('1'));
  assert.equal(tick().z, 1);
});

test('custom aim, interaction and order keys cover deliberate lift, lowering and all the new orders', () => {
  const squad: SquadState = { ...squadOf([null, down]), aid: { does: 'revive', slot: 1, held: 0, seconds: 3 } };
  const { shell, send, asked } = withSquad(squad);
  shell.prefs = { ...shell.prefs, customKeys: { standard: { interact: 'O', aim: 'L', orders: 'N' } } };
  send(key('l'), key('o'), key('o', false), key('l', false));
  assert.deepEqual(asked(), ['carry']);
  shell.stepped({ ...shell.run!, squad: { ...squad, aid: { does: 'lower', slot: 1, held: 0, seconds: 0 } } }, []);
  send(key('o'), key('o', false));
  assert.deepEqual(asked(), ['setDown']);
  shell.stepped({ ...shell.run!, squad }, []);
  for (let i = 4; i < 8; i++) {
    send(key('n'), key(String(i + 1)), key(String(i + 1), false), key('n', false));
    assert.deepEqual(asked(), [orders[i]]);
  }
});
