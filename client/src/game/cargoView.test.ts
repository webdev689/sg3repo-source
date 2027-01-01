import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CargoSlot } from '../../../shared/cargo.ts';
import { controls, hear } from './controls.ts';
import { missionHint } from '../mission/scene/missionHud.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { fileOf, key, padOf, painted, pointer, runAt, shellAt } from './shellForTests.ts';
import { cargoView } from './cargoView.ts';
import type { FieldRun } from './menuState.ts';

const pack = { width: 5, height: 4, items: [] };
const source = { width: 3, height: 2, items: [] };
const state = (revision: number, paused = false, t = 3, open = true) =>
  runAt('operation', {
    context: 'deployment',
    ...{ paused, t },
    hold: {
      t: 1,
      finds: [{ kind: 'alloy', x: 2, z: 4, count: 1, container: 'desk', taken: null }],
      outcome: null,
      cargo: { pack, pad: 0, revision, opened: 1, ...(open && { index: 0, source }) },
      waves: 0,
      gates: [],
      core: { hp: 100, full: 100 },
      exit: { phase: 'locked' },
    } as unknown as NonNullable<FieldRun['hold']>,
  });

test('searching leaves play uninterrupted, explicit inspection forwards changes and closes on resume', () => {
  const { shell, said, clear } = shellAt('operation', { context: 'deployment' });
  clear();
  const run = state(1);
  assert.equal(cargoView(run)?.label, 'desk');
  shell.stepped(run, []);
  assert.equal(shell.route, '');
  assert.equal(shell.take().acts, undefined);
  shell.action('i');
  assert.equal(shell.route, 'paused');
  assert.deepEqual(shell.take().acts, ['pause']);
  assert.ok(
    said.some(
      (message) => message.kind === 'menu' && message.menu?.kind === 'paused' && message.menu.cargo?.label === 'desk',
    ),
  );
  clear();
  shell.stepped(state(1, true), []);
  assert.ok(!said.some((message) => message.kind === 'cargoView'));
  shell.choose({ kind: 'cargo', command: 32768 });
  assert.deepEqual(shell.take().acts, [{ cargo: 32768 }]);
  shell.stepped(state(2, true), []);
  assert.ok(said.some((message) => message.kind === 'cargoView' && message.cargo.revision === 2));
  shell.choose({ kind: 'resume' });
  assert.deepEqual(shell.take().acts, [{ cargo: 1 }, 'pause']);
  shell.choose({ kind: 'cargo', command: 32768 });
  assert.equal(shell.take().acts, undefined);
  assert.equal(cargoView({ ...run, dead: true }), undefined);
});

test('a commander losing control during a search cannot keep issuing orders from a stale pack', () => {
  const { shell, said, clear } = shellAt('operation', { context: 'deployment' });
  shell.stepped(state(1), []);
  shell.action('i');
  shell.take();
  clear();
  shell.stepped({ ...state(1, true), dead: true }, []);
  assert.equal(shell.route, '');
  assert.ok(said.some((message) => message.kind === 'menu' && message.menu === null));
  shell.choose({ kind: 'cargo', command: 32768 });
  assert.deepEqual(shell.take().acts, ['pause']);
});

test('being downed while searching retires the open source before another order can be submitted', () => {
  const { shell, clear } = shellAt('operation', { context: 'deployment' });
  shell.stepped(state(1), []);
  shell.action('i');
  shell.take();
  clear();
  const down = {
    ...state(1, true),
    squad: { fall: { state: 'down', age: 0, by: null } } as NonNullable<FieldRun['squad']>,
  };
  assert.equal(cargoView(down), undefined);
  shell.stepped(down, []);
  assert.equal(shell.route, '');
  shell.choose({ kind: 'cargo', command: 32768 });
  assert.deepEqual(shell.take().acts, ['pause']);
});

/** A page on a mission it came back to: `opens` takes each of these ticks, by the mission's time at its end, with the
 *  search open or closed, and gives those at which the desk opened. */
function backOnMission() {
  const { shell, said } = shellAt('operation', { context: 'deployment', t: 0 });
  let paused = false;
  const opens = (ticks: readonly number[], open: boolean) =>
    ticks.filter((t) => {
      shell.stepped(state(open ? 1 : 2, paused, t, open), []);
      // Inspect and resume may both arrive between simulation ticks.
      const turns = shell.take().acts?.filter((act) => act === 'pause').length ?? 0;
      const pauses = turns % 2 === 1;
      paused = paused !== pauses;
      return pauses && paused;
    });
  return { shell, said, opens };
}
/** The ticks of a page that is up to date, which follow `from` for so many `seconds`. */
const onFrom = (from: number, seconds: number) =>
  Array.from({ length: seconds * 60 }, (_none, index) => from + (index + 1) / 60);

test('a page that catches up opens no desk for a search closed long ago, though the link stalls over it', () => {
  const { shell, opens } = backOnMission();
  assert.deepEqual(opens([4, 8, 10], true), []);
  // It has taken all it heard, and plays on by itself until the room says more.
  assert.deepEqual(opens(onFrom(10, 1.5), true), []);
  assert.deepEqual(opens([15, 19, ...onFrom(19, 3)], false), []);
  assert.equal(shell.route, '');
});

test('a search still open after catch-up waits for explicit inspection', () => {
  const { shell, opens } = backOnMission();
  assert.deepEqual(opens([4, 8, 10], true), []);
  assert.deepEqual(opens(onFrom(10, 3), true), []);
  shell.action('i');
  assert.equal(shell.route, 'paused');
  shell.choose({ kind: 'resume' });
  assert.equal(shell.paused, false);
  assert.deepEqual(opens(onFrom(13, 3), true), []);
  assert.equal(shell.route, '');
});

test('a pack open as the link was lost shows what the room has while the page catches up', () => {
  const { shell, said, opens } = backOnMission();
  assert.deepEqual(opens([1], true), []);
  shell.action('i');
  assert.deepEqual(opens([2], true), [2]);
  opens([5], false);
  assert.ok(said.some((message) => message.kind === 'cargoView' && message.cargo.revision === 2));
  shell.stepped({ ...state(2, true, 9, false), dead: true }, []);
  assert.equal(shell.route, '');
});

test('a Medpatch or a Frag spent while the menu is open is told, though no order changed the pack', () => {
  const { shell, said, clear } = shellAt('operation', { context: 'deployment' });
  const field = (medkit: number[]) => ({ credits: 0, alloy: 0, plate: [], medkit });
  const carrying = (frags: number, issued: number, paused = true): FieldRun => ({
    ...state(1, paused),
    frags,
    profile: fileOf({ haul: { bank: field([0, 0, 0, 0, 0]), field: field([issued, 0, 0, 0, 0]) } }),
  });
  const told = () =>
    said.flatMap((one) =>
      one.kind === 'cargoView' ? [[one.cargo.frags, one.cargo.medkit[0], one.cargo.grenade?.kind]] : [],
    );
  shell.stepped(carrying(2, 3, false), []);
  shell.action('i');
  assert.equal(shell.route, 'paused');
  clear();
  shell.stepped(carrying(2, 3), []);
  assert.deepEqual(told(), []);
  shell.stepped(carrying(2, 2), []);
  shell.stepped(carrying(1, 2), []);
  shell.stepped({ ...carrying(1, 2), grenade: { kind: 'inferno', grade: 1 } }, []);
  assert.deepEqual(told(), [
    [2, 2, undefined],
    [1, 2, undefined],
    [1, 2, 'inferno'],
  ]);
});

test('the cargo title follows the actual deposit, remaining satchel or weapon case', () => {
  const run = state(1);
  const hold = run.hold!;
  for (const [find, label] of [
    [{ kind: 'alloy', count: 2, ore: 'broken' }, 'Alloy ore'],
    [{ kind: 'alloy', count: 2, ore: 'broken', container: 'satchel', searched: true }, 'satchel'],
    [{ kind: 'weapon', count: 1 }, 'weapon case'],
    [{ kind: 'shards', count: 10 }, 'satchel'],
    [{ kind: 'alloy', count: 1, container: 'locker', storey: 1 }, 'locker · Floor 2'],
  ] as const) {
    const finds = [{ x: 1, z: 2, taken: null, ...find }];
    assert.equal(cargoView({ ...run, hold: { ...hold, finds } })?.label, label);
  }
});

const stock: CargoSlot = { id: 'field-a', kind: 'material', count: 3, tier: 0, x: 0, y: 0 };
function search(t: number, complete = false) {
  const run = state(complete ? 2 : 1, false, t);
  return {
    ...run,
    hold: {
      ...run.hold!,
      finds: [{ ...run.hold!.finds[0]!, target: !complete, taken: complete ? t : null }],
      use: complete ? null : { does: 'take' as const, held: 0, seconds: 0.4 },
      cargo: {
        ...run.hold!.cargo!,
        source: { ...source, items: complete ? [] : [stock] },
        pack: { ...pack, items: complete ? [stock] : [] },
      },
    },
  };
}
const view = { width: 768, height: 432, ratio: 1 };
test('holding a remapped key, pad or touch through search sends exactly one request, retaining aim and movement', () => {
  for (const mode of ['keys', 'pad', 'touch'] as const) {
    const { shell, asked } = shellAt('operation', { context: 'deployment' });
    shell.prefs = { ...shell.prefs, customKeys: { standard: { interact: 'L', inventory: 'N' } } };
    const open = search(3);
    shell.stepped(open, []);
    painted(shell);
    if (mode === 'touch') {
      const use = touchButtons().find((button) => button[4] === 'e')!;
      hear(shell, [pointer('down', 'touch', ...spot(use))], view);
    } else if (mode === 'keys') {
      hear(shell, [key('l'), key('w'), key('k')], view);
    }
    const input = () => ({ ...controls(shell, mode === 'pad' ? padOf([0]) : null), ...shell.take() });
    const first = input();
    assert.equal(first.interact, false, mode);
    if (mode === 'keys') {
      assert.equal(first.aim, true);
      assert.notEqual(first.z, 0);
    }
    shell.stepped(search(3.2), []);
    assert.equal(input().acts, undefined);
    assert.ok(shell.run!.lootStatus!.progress! > 0);
    const use = mode === 'keys' ? 'L' : mode === 'pad' ? 'A' : 'Use';
    const inspect = mode === 'keys' ? 'Tab / N' : mode === 'pad' ? 'Start' : 'II';
    const prompt = missionHint(shell.run!, use, inspect)!;
    assert.ok(prompt[0].startsWith(use + '   Hold to pack · 3 Materials'));
    assert.ok(prompt[0].endsWith(inspect + '   Inspect'));
    shell.stepped(search(3.37), []);
    assert.deepEqual(input().acts, [{ cargo: 2 ** 17 + 2 }], mode);
    assert.equal(input().acts, undefined);
    shell.stepped(search(3.4, true), []);
    assert.deepEqual(shell.run?.lootStatus?.packed, [stock]);
    assert.deepEqual(missionHint(shell.run, use, inspect), ['Packed 3 Materials']);
    assert.equal(input().interact, false);
    shell.stepped(search(3.6), []);
    assert.equal(input().acts, undefined);
    assert.equal(shell.route, '');
    assert.deepEqual(asked, []);
  }
});

test('release, leaving reach, a new target or a catch-up interrupts the hold without issuing a transfer', () => {
  for (const change of ['release', 'out', 'pad', 'target', 'late', 'behind']) {
    const { shell } = shellAt('operation', { context: 'deployment' });
    shell.stepped(search(3), []);
    shell.interaction.press('keyboard');
    shell.take();
    const next = search(change === 'late' ? 7 : 3.4);
    if (change === 'release') shell.interaction.release('keyboard');
    if (change === 'pad') next.hold.cargo.pad = 1;
    if (change === 'target') next.hold.finds[0]!.target = false;
    shell.stepped(change === 'out' ? state(2, false, 3.4, false) : next, [], change === 'behind');
    assert.equal(shell.take().acts, undefined, change);
    assert.equal(shell.route, '');
    if (change === 'release') {
      shell.prefs = { ...shell.prefs, customKeys: { standard: { inventory: 'N' } } };
      hear(shell, [key('n')], view);
      assert.equal(shell.route, 'paused');
    }
  }
});

test('a full pack keeps the inspection shortcut, and unconfirmed stock never gets a receipt', () => {
  const { shell } = shellAt('operation', { context: 'deployment' });
  const full = search(3);
  full.hold.cargo.pack = { width: 1, height: 1, items: [{ ...stock, id: 'field-b', count: 10 }] };
  shell.stepped(full, []);
  assert.equal(missionHint(shell.run!, 'E', 'Tab / I')?.[0], 'No room · 1 left     Tab / I   Inspect');
  shell.interaction.press('keyboard');
  shell.take();
  shell.stepped({ ...full, t: 3.4 }, []);
  assert.equal(shell.take().acts, undefined);
  assert.equal(shell.run?.lootStatus?.packed, undefined);
});

test('the field hold cannot suppress a later rescue or an intro interaction', () => {
  const { shell } = shellAt('operation', { context: 'deployment' });
  shell.stepped(search(3), []);
  shell.interaction.press('pad');
  shell.take();
  shell.interaction.release('pad');
  shell.take();
  for (const step of ['breach', 'survivors'] as const) {
    shell.stepped(runAt(step), []);
    shell.interaction.press('pad');
    for (const t of [3.1, 3.2, 3.3]) {
      shell.stepped(runAt(step, { t }), []);
      assert.equal(shell.take().interact, undefined);
    }
  }
});

test('an empty search consumes the hold until the button is released', () => {
  const { shell } = shellAt('operation', { context: 'deployment' });
  shell.interaction.press('pad');
  shell.stepped(state(1), []);
  assert.equal(shell.take().interact, false);
  shell.stepped(search(3.1), []);
  assert.equal(shell.take().interact, false);
  shell.stepped(search(3.5), []);
  assert.equal(shell.take().acts, undefined);
});

test('a continuous press first searches and then packs only the cache the room just opened', () => {
  for (const previous of [false, true]) {
    const { shell } = shellAt('operation', { context: 'deployment' });
    const start = search(3);
    // Another cache can be nearer while the old grid is still within reach.
    start.hold.finds[0]!.target = false;
    start.hold.finds.push({ ...start.hold.finds[0]!, x: 3, target: true });
    const searching = previous
      ? start
      : {
          ...start,
          hold: { ...start.hold, cargo: { pack, pad: 0, revision: 0, opened: 0 } },
        };
    shell.stepped(searching, []);
    shell.interaction.press('keyboard');
    assert.equal(shell.take().interact, undefined);
    shell.stepped(search(3.4), []);
    assert.equal(shell.take().interact, false);
    shell.stepped(search(3.78), []);
    assert.deepEqual(shell.take().acts, previous ? undefined : [{ cargo: 2 ** 17 + 2 }]);
  }
});

test('a revive or objective press cannot silently loot the cache underneath when it finishes', () => {
  for (const action of ['aid', 'call']) {
    const { shell } = shellAt('operation', { context: 'deployment' });
    const open = search(3);
    const aid = { does: 'revive', slot: 1, held: 0, seconds: 3 };
    const squad = { me: 0, mates: [], aid } as unknown as NonNullable<FieldRun['squad']>;
    const run: FieldRun =
      action === 'aid'
        ? { ...open, squad }
        : { ...open, hold: { ...open.hold, use: { does: 'call', held: 0, seconds: 1 } } };
    shell.stepped(run, []);
    hear(shell, [key('e')], view);
    const tick = () => ({ ...controls(shell, null), ...shell.take() });
    assert.equal(tick().interact, true);
    for (const t of [3.1, 3.5]) {
      shell.stepped(search(t), []);
      const result = tick();
      assert.equal(result.interact, false, action);
      assert.equal(result.acts, undefined, action);
    }
    hear(shell, [key('e', false), key('e')], view);
    assert.equal(tick().interact, false);
    tick();
    shell.stepped(search(3.9), []);
    assert.deepEqual(tick().acts, [{ cargo: 2 ** 17 + 2 }]);
  }
});

test('boarding and occupied hands interrupt a pack hold through release', () => {
  for (const action of ['boarding', 'patching', 'strike']) {
    const { shell } = shellAt('operation', { context: 'deployment' });
    shell.stepped(search(3), []);
    shell.interaction.press('keyboard');
    shell.take();
    const open = search(3.4);
    const run: FieldRun =
      action === 'boarding'
        ? {
            ...open,
            p: { ...open.p, inRing: false },
            hold: { ...open.hold, exit: { ...open.hold.exit, phase: 'closing' } },
          }
        : action === 'patching'
          ? {
              ...open,
              utility: { held: true, stock: 1, item: { kind: 'medkit', grade: 0, phase: 'use', ms: 3 } },
            }
          : { ...open, blade: { ready: false } as NonNullable<FieldRun['blade']> };
    shell.stepped(run, []);
    if (action === 'boarding') assert.deepEqual(missionHint(shell.run!, 'E', 'Tab / I'), ['Get inside the ring']);
    assert.equal(shell.take().acts, undefined, action);
    shell.stepped(search(3.8), []);
    assert.equal(shell.take().acts, undefined, action);
  }
});

test('when a top-up fills the last stack the HUD confirms its exact quantity and keeps Inspect', () => {
  const { shell } = shellAt('operation', { context: 'deployment' });
  const deployed = { ...stock, id: 'deployed', count: 8 };
  const supplies = { ...stock, id: 'field-tool', kind: 'repairTool' as const, x: 1, count: 1 };
  const glance = (t: number, count = 8) => {
    const open = search(t);
    open.hold.cargo.source.items = [supplies, { ...stock, count: 11 - count }];
    open.hold.cargo.pack = { width: 1, height: 1, items: [{ ...deployed, count }] };
    open.hold.cargo.revision = count === 8 ? 1 : 2;
    shell.stepped(open, []);
    return missionHint(shell.run!, 'E', 'Tab / I')![0];
  };
  assert.equal(glance(3), 'E   Hold to pack · 2 stacks     Tab / I   Inspect');
  shell.interaction.press('keyboard');
  shell.take();
  glance(3.4);
  assert.deepEqual(shell.take().acts, [{ cargo: 2 ** 17 + 2 }]);
  assert.equal(glance(3.5, 10), 'Packed 2 Materials · 2 left     Tab / I   Inspect');
  for (const t of [3.9, 4.3, 4.7, 5.1]) glance(t, 10);
  assert.equal(glance(5.3, 10), 'No room · 2 left     Tab / I   Inspect');
});

test('receipts survive lost contact, never reuse a pack increase, and retire on a new search', () => {
  for (const change of ['departed', 'shared', 'rejected']) {
    const { shell } = shellAt('operation', { context: 'deployment' });
    const open = search(3);
    open.hold.cargo.source.items.push({ ...stock, id: 'field-b', x: 1 });
    shell.stepped(open, []);
    shell.interaction.press('keyboard');
    shell.take();
    shell.stepped({ ...open, t: 3.4 }, []);
    assert.deepEqual(shell.take().acts, [{ cargo: 2 ** 17 + 2 }]);
    const next = search(3.45, true);
    if (change === 'rejected') next.hold.cargo.pack.items = [];
    const stepped =
      change === 'departed'
        ? { ...next, hold: { ...next.hold, cargo: { pad: 0, revision: 3, opened: 1, pack: next.hold.cargo.pack } } }
        : next;
    shell.stepped(stepped, []);
    assert.deepEqual(shell.run!.lootStatus?.packed, change === 'rejected' ? undefined : [stock], change);
    const other = search(3.55);
    other.hold.cargo.opened++;
    shell.stepped(other, []);
    assert.equal(shell.run!.lootStatus?.packed, undefined);
  }
});

test('the shared pack follows a deployed drone until shutdown without refreshing every frame', () => {
  const { shell, said, clear } = shellAt('operation', { context: 'deployment' });
  const item = { kind: 'medDrone', grade: 2, phase: 'idle', ms: 0 } as const;
  const drone = { kind: 'medDrone', grade: 2, x: 1, y: 2, z: 3, yaw: 0, remaining: 80, left: 30 } as const;
  const deployed = { ...state(1, true), utility: { item, held: false, stock: 0 }, drone };
  shell.stepped({ ...state(1), utility: { item, held: false, stock: 1 } }, []);
  assert.equal(shell.route, '');
  shell.action('i');
  assert.ok(said.some((msg) => msg.kind === 'menu' && msg.menu?.kind === 'paused' && msg.menu.device?.stock === 1));
  clear();
  shell.stepped(deployed, []);
  assert.ok(said.some((msg) => msg.kind === 'cargoView' && msg.cargo.device?.flying));
  clear();
  shell.stepped({ ...deployed, drone: { ...drone, left: 25, remaining: 75 } }, []);
  assert.ok(!said.some((msg) => msg.kind === 'cargoView'));
  shell.stepped({ ...deployed, drone: { ...drone, left: 0, spent: 3 } }, []);
  assert.ok(said.some((msg) => msg.kind === 'cargoView' && msg.cargo.device?.flying === false));
});
