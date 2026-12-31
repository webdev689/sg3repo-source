import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileOf, runAt, shellAt } from './shellForTests.ts';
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

test('opening a source raises the deployed pack once, forwards changes and dismisses the source on resume', () => {
  const { shell, said, clear } = shellAt('operation', { context: 'deployment' });
  clear();
  const run = state(1);
  assert.equal(cargoView(run)?.label, 'desk');
  shell.stepped(run, []);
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
      const pauses = !!shell.take().acts?.includes('pause');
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

test('a search still open once the page has caught up opens its desk, and only once', () => {
  const { shell, opens } = backOnMission();
  assert.deepEqual(opens([4, 8, 10], true), []);
  assert.equal(opens(onFrom(10, 3), true).length, 1);
  assert.equal(shell.route, 'paused');
  shell.choose({ kind: 'resume' });
  assert.deepEqual(opens(onFrom(13, 3), true), []);
  assert.equal(shell.route, '');
});

test('a pack open as the link was lost shows what the room has while the page catches up', () => {
  const { shell, said, opens } = backOnMission();
  assert.equal(opens([1], true).length, 1);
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

test('the shared pack follows a deployed drone until shutdown without refreshing every frame', () => {
  const { shell, said, clear } = shellAt('operation', { context: 'deployment' });
  const item = { kind: 'medDrone', grade: 2, phase: 'idle', ms: 0 } as const;
  const drone = { kind: 'medDrone', grade: 2, x: 1, y: 2, z: 3, yaw: 0, remaining: 80, left: 30 } as const;
  const deployed = { ...state(1, true), utility: { item, held: false, stock: 0 }, drone };
  shell.stepped({ ...state(1), utility: { item, held: false, stock: 1 } }, []);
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
