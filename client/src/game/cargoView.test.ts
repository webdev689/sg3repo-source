import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quickCargo } from '../../../shared/fieldCargo.ts';
import type { CargoSlot } from '../../../shared/cargo.ts';
import type { Start } from '../../../shared/rooms/rally.ts';
import type { SharedMission } from '../rules/company.ts';
import type { MissionInput } from '../rules/input.ts';
import { together } from './sharedPlay.ts';
import { controls, hear } from './controls.ts';
import { missionHint } from '../mission/scene/missionHud.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { fileOf, key, padOf, painted, pointer, runAt, shellAt } from './shellForTests.ts';
import { cargoView } from './cargoView.ts';
import type { FieldRun } from './menuState.ts';

const stock: CargoSlot = { id: 'field-a', kind: 'material', count: 3, tier: 0, x: 0, y: 0 };
const pack = { width: 5, height: 4, items: [] };
const source = { width: 3, height: 2, items: [stock] };
const state = (revision: number, paused = false, t = 3, open = true) =>
  runAt('operation', {
    context: 'deployment',
    ...{ paused, t },
    hold: {
      t: 1,
      finds: [{ kind: 'alloy', x: 2, z: 4, count: 1, container: 'desk', target: true, taken: null }],
      use: { does: 'take', held: 0, seconds: 0.4 },
      outcome: null,
      cargo: { pack, pad: 0, revision, opened: 1, ...(open && { index: 0, source }) },
      waves: 0,
      gates: [],
      core: { hp: 100, full: 100 },
      exit: { phase: 'locked' },
    } as unknown as NonNullable<FieldRun['hold']>,
  });

test('a finished search opens both grids, forwards changes and closes on resume', () => {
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

test('a search redraws the field on room ticks or pack changes without unpausing either kind of mission', () => {
  for (const names of [['Pilot'], ['Pilot', 'Rook']]) {
    const { shell, figures } = shellAt('operation', { context: 'deployment' });
    const start = { names, soldiers: [], planned: { level: 1 } } as unknown as Start;
    const sent: MissionInput[] = [];
    let record = state(1);
    const play = together(
      { lands() {}, tick: (input) => void sent.push(input) },
      { state: () => record } as SharedMission,
      start,
      0,
      null,
    );
    const enter = () => shell.stepped({ ...play.state(), context: 'deployment', company: play.company! }, []);
    enter();
    const scene = shell.looting;
    assert.ok(scene);
    assert.equal(scene.changed(shell.run!), true);
    assert.deepEqual(figures, []);
    play.tick(shell.take());
    enter();
    assert.equal(shell.playable(), false);
    assert.equal(scene.changed(shell.run!), false);
    play.tick({ fire: true, interact: true });
    assert.equal(sent.length, names.length === 1 ? 0 : 2);
    assert.ok(sent.every((input) => !input.fire && !input.interact));
    if (sent.length) record = state(1, false, 3.1);
    enter();
    assert.equal(scene.changed(shell.run!), names.length > 1);
    record = state(2, false, record.t, false);
    enter();
    assert.equal(shell.looting, scene);
    assert.equal(scene.changed(shell.run!), true);
    assert.equal(scene.changed(shell.run!), false);
    shell.choose({ kind: 'resume' });
    assert.equal(shell.looting, undefined);
    play.tick(shell.take());
    enter();
    assert.equal(shell.playable(), true);
    shell.togglePause();
    assert.equal(shell.looting, undefined);
    assert.equal(figures.length, 1);
  }
});

test('a commander losing control during a search cannot keep issuing orders from a stale pack', () => {
  const { shell, said, clear } = shellAt('operation', { context: 'deployment' });
  shell.stepped(state(1), []);
  shell.take();
  clear();
  shell.stepped({ ...state(1, true), dead: true }, []);
  assert.equal(shell.route, '');
  assert.equal(shell.looting, undefined);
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
  assert.equal(shell.looting, undefined);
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

function searching(t: number) {
  const run = state(0, false, t, false);
  return { ...run, hold: { ...run.hold!, cargo: { pack, pad: 0, revision: 0, opened: 0 } } };
}

const view = { width: 768, height: 432, ratio: 1 };
test('remapped key, pad and touch open the source and pack without transferring, even through a long hold', () => {
  for (const mode of ['keys', 'pad', 'touch'] as const) {
    const { shell, said } = shellAt('operation', { context: 'deployment' });
    shell.prefs = { ...shell.prefs, customKeys: { standard: { interact: 'L', inventory: 'N' } } };
    shell.stepped(searching(3), []);
    painted(shell);
    if (mode === 'touch') {
      const use = touchButtons().find((button) => button[4] === 'e')!;
      hear(shell, [pointer('down', 'touch', ...spot(use))], view);
    } else if (mode === 'keys') {
      hear(shell, [key('l'), key('w'), key('k')], view);
    }
    const input = () => ({ ...controls(shell, mode === 'pad' ? padOf([0]) : null), ...shell.take() });
    assert.equal(input().interact, true, mode);
    shell.stepped(searching(3.2), []);
    assert.equal(input().acts, undefined);
    shell.stepped(state(1, false, 3.4), []);
    assert.equal(shell.route, 'paused');
    assert.deepEqual(input().acts, ['pause'], mode);
    const grids = said.flatMap((msg) => (msg.kind === 'menu' && msg.menu?.kind === 'paused' ? [msg.menu.cargo] : []));
    assert.equal(grids.length, 1);
    assert.deepEqual(grids[0]?.source, source);
    assert.deepEqual(grids[0]?.pack, pack);
    for (const t of [3.6, 3.8, 4.2]) {
      shell.stepped(state(1, true, t), []);
      assert.equal(input().acts, undefined, mode);
    }
    const command = quickCargo(grids[0])!;
    shell.choose({ kind: 'cargo', command });
    assert.deepEqual(input().acts, [{ cargo: 2 ** 17 + 2 }]);
    assert.equal(input().acts, undefined);
  }
});

test('a fresh landing starts its own clock and can search immediately, even after a long previous run', () => {
  const { shell } = shellAt('operation', { context: 'deployment', t: 45 });
  shell.made(searching(0.03), []);
  shell.interaction.press('keyboard');
  for (const t of [0.1, 0.2, 0.3]) {
    shell.stepped(searching(t), []);
    assert.equal(shell.take().interact, undefined);
  }
  shell.stepped(state(1, false, 0.5), []);
  assert.deepEqual(shell.take().acts, ['pause']);
});

test('a landing still replaying room history cannot open a search that has already closed', () => {
  const { shell } = shellAt('operation', { context: 'deployment', t: 45 });
  shell.made(state(1, false, 4), [], true);
  assert.equal(shell.route, '');
  shell.stepped(state(2, false, 4.1, false), []);
  shell.stepped(state(2, false, 6.2, false), []);
  assert.equal(shell.take().acts, undefined);
});

test('a full pack and releasing just as the room finishes still open the grid for rearranging', () => {
  const { shell, said } = shellAt('operation', { context: 'deployment' });
  shell.stepped(searching(3), []);
  shell.interaction.press('keyboard');
  shell.take();
  shell.interaction.release('keyboard');
  const open = state(1);
  const full = { width: 1, height: 1, items: [{ ...stock, id: 'field-b', count: 10 }] };
  const cargo = { ...open.hold!.cargo!, pack: full };
  assert.equal(quickCargo(cargo), null);
  shell.stepped({ ...open, hold: { ...open.hold!, cargo } }, []);
  assert.deepEqual(shell.take().acts, ['pause']);
  assert.ok(said.some((msg) => msg.kind === 'menu' && msg.menu?.kind === 'paused' && msg.menu.cargo?.pack === full));
});

test('a remapped inventory shortcut still opens the pack away from loot', () => {
  const { shell, said } = shellAt('operation', { context: 'deployment' });
  shell.stepped(searching(3), []);
  shell.prefs = { ...shell.prefs, customKeys: { standard: { inventory: 'N' } } };
  hear(shell, [key('n')], view);
  assert.equal(shell.route, 'paused');
  assert.ok(
    said.some(
      (msg) => msg.kind === 'menu' && msg.menu?.kind === 'paused' && msg.menu.cargo?.pack && !msg.menu.cargo.source,
    ),
  );
});

test('a real reopen is distinct from a stale snapshot, changing revision or walking back into range', () => {
  const { shell } = shellAt('operation', { context: 'deployment' });
  shell.stepped(state(1), []);
  assert.deepEqual(shell.take().acts, ['pause']);
  shell.stepped(state(1, true), []);
  shell.choose({ kind: 'resume' });
  assert.deepEqual(shell.take().acts, [{ cargo: 1 }, 'pause']);
  for (const run of [state(2), state(3, false, 3.1, false), state(3, false, 3.2)]) {
    shell.stepped(run, []);
    assert.equal(shell.route, '');
    assert.equal(shell.take().acts, undefined);
  }
  const reopened = state(4, false, 3.3);
  shell.stepped({ ...reopened, hold: { ...reopened.hold!, cargo: { ...reopened.hold!.cargo!, opened: 2 } } }, []);
  assert.equal(shell.looting?.changed(shell.run!), true);
  assert.deepEqual(shell.take().acts, ['pause']);
});

test('losing reach, switching soldiers, another target and historical ticks cannot open a stale search', () => {
  for (const change of ['out', 'pad', 'target', 'late', 'behind']) {
    const { shell } = shellAt('operation', { context: 'deployment' });
    shell.stepped(searching(3), []);
    shell.interaction.press('keyboard');
    shell.take();
    const next = state(1, false, change === 'late' ? 7 : 3.4, change !== 'out');
    const hold = next.hold!;
    const cargo = { ...hold.cargo!, pad: change === 'pad' ? 1 : 0 };
    const finds = hold.finds.map((spot) => ({ ...spot, target: change !== 'target' }));
    shell.stepped({ ...next, hold: { ...hold, cargo, finds } }, [], change === 'behind');
    assert.equal(shell.take().acts, undefined, change);
    assert.equal(shell.route, '');
  }
});

test('the field hold cannot suppress a later rescue or an intro interaction', () => {
  const { shell } = shellAt('operation', { context: 'deployment' });
  shell.stepped(searching(3), []);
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
  const run = state(1);
  const cargo = { ...run.hold!.cargo!, source: { ...source, items: [] } };
  shell.stepped({ ...run, hold: { ...run.hold!, cargo } }, []);
  assert.equal(shell.route, '');
  assert.equal(shell.take().interact, false);
  shell.stepped(state(2, false, 3.1, false), []);
  assert.equal(shell.take().interact, false);
  shell.interaction.release('pad');
  shell.take();
  shell.interaction.press('pad');
  assert.equal(shell.take().interact, undefined);
});

test('a revive or objective press cannot silently loot the cache underneath when it finishes', () => {
  for (const action of ['aid', 'call']) {
    const { shell } = shellAt('operation', { context: 'deployment' });
    const open = searching(3);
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
      shell.stepped(searching(t), []);
      const result = tick();
      assert.equal(result.interact, false, action);
      assert.equal(result.acts, undefined, action);
    }
    hear(shell, [key('e', false), key('e')], view);
    assert.equal(tick().interact, false);
    tick();
    shell.stepped(state(1, false, 3.9), []);
    assert.deepEqual(tick().acts, ['pause']);
  }
});

test('boarding and occupied hands interrupt a search through release', () => {
  for (const action of ['boarding', 'patching', 'strike']) {
    const { shell } = shellAt('operation', { context: 'deployment' });
    shell.stepped(searching(3), []);
    shell.interaction.press('keyboard');
    shell.take();
    const open = state(1, false, 3.4);
    const run: FieldRun =
      action === 'boarding'
        ? {
            ...open,
            p: { ...open.p, inRing: false },
            hold: { ...open.hold!, exit: { ...open.hold!.exit, phase: 'closing' } },
          }
        : action === 'patching'
          ? {
              ...open,
              utility: { held: true, stock: 1, item: { kind: 'medkit', grade: 0, phase: 'use', ms: 3 } },
            }
          : { ...open, blade: { ready: false } as NonNullable<FieldRun['blade']> };
    shell.stepped(run, []);
    if (action === 'boarding') assert.deepEqual(missionHint(shell.run!, 'E'), ['Get inside the ring']);
    assert.equal(shell.take().acts, undefined, action);
    shell.stepped(state(1, false, 3.8), []);
    assert.equal(shell.take().acts, undefined, action);
  }
});

test('the shared pack follows a deployed drone until shutdown without refreshing every frame', () => {
  const { shell, said, clear } = shellAt('operation', { context: 'deployment' });
  const item = { kind: 'medDrone', grade: 2, phase: 'idle', ms: 0 } as const;
  const drone = { kind: 'medDrone', grade: 2, x: 1, y: 2, z: 3, yaw: 0, remaining: 80, left: 30 } as const;
  const deployed = { ...state(1, true), utility: { item, held: false, stock: 0 }, drone };
  shell.stepped({ ...state(1), utility: { item, held: false, stock: 1 } }, []);
  assert.equal(shell.route, 'paused');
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

test('a Company plays on round a search and stays heard, a soldier alone stops the clock in silence', () => {
  for (const names of [['Pilot'], ['Pilot', 'Rook']]) {
    const { shell, score, clear } = shellAt('operation', { context: 'deployment' });
    const shared = names.length > 1;
    const company = { names } as unknown as NonNullable<FieldRun['company']>;
    const turn = (revision: number, paused: boolean, t: number) => ({ ...state(revision, paused, t), company });
    shell.stepped(turn(1, false, 3), []);
    assert.ok(shell.looting);
    shell.take();
    const paused = () => score.flatMap((said) => (said.kind === 'pause' ? said.paused : []));
    assert.deepEqual(paused(), [!shared]);
    shell.stepped(turn(1, true, 3), []);
    shell.shown(false);
    assert.equal(paused().at(-1), !shared, 'the page shown again says the same');
    clear();
    shell.stepped(
      {
        ...turn(2, true, 3.1),
        loot: { receipts: [{ id: 1, kind: 'alloy', count: 1, tier: 0, at: 3.1 }] },
      } as unknown as FieldRun,
      [],
    );
    assert.equal(
      score.some((said) => said.kind === 'fx'),
      shared,
      'what is taken is heard',
    );
    shell.togglePause();
    shell.take();
    shell.stepped({ ...state(3, false, 3.2, false), company }, []);
    shell.togglePause();
    assert.equal(shell.looting, undefined);
    assert.equal(paused().at(-1), true, 'the whole pause menu is silent, as ever');
  }
});

test('a mission that ends over an open grid gives the sound back to what comes next', () => {
  for (const kind of ['finish', 'defeat'] as const) {
    const { shell, score } = shellAt('operation', { context: 'deployment' });
    shell.stepped(state(1), []);
    shell.take();
    shell.stepped({ ...state(1, true), hold: undefined, dead: kind === 'defeat' } as unknown as FieldRun, [{ kind }]);
    const last = score.findLast((said) => said.kind === 'pause');
    assert.equal(last?.kind === 'pause' && last.paused, false, kind);
  }
});

test('the clock set back a tick by the room does not use up the hold of a second search', () => {
  const { shell } = shellAt('operation', { context: 'deployment' });
  const input = () => ({ ...controls(shell, null), ...shell.take() });
  shell.stepped(state(1), []);
  shell.togglePause();
  input();
  shell.stepped(state(2, false, 6, false), []);
  hear(shell, [key('e')], view);
  assert.equal(input().interact, true);
  shell.stepped(state(2, false, 5.95, false), []);
  assert.equal(input().interact, true, 'the room still hears the hold');
});
