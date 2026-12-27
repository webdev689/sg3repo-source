import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAt, shellAt } from './shellForTests.ts';
import { cargoView } from './cargoView.ts';
import type { FieldRun } from './menuState.ts';

const pack = { width: 5, height: 4, items: [] };
const source = { width: 3, height: 2, items: [] };
const state = (revision: number, paused = false) =>
  runAt('operation', {
    context: 'deployment',
    paused,
    hold: {
      t: 1,
      finds: [{ kind: 'alloy', x: 2, z: 4, count: 1, container: 'desk', taken: null }],
      outcome: null,
      cargo: { pack, pad: 0, revision, opened: 1, index: 0, source },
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
