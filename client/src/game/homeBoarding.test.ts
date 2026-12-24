import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Platform } from '../platform/platform.ts';
import { HomeRoute } from './homeRoute.ts';
import { fileOf, runAt, scene, shellAt } from './shellForTests.ts';

test('a commander from before the Foundry pledge signs it in the court, and boards', async () => {
  const profile = fileOf({ cleared: true, save: 'orbit' });
  const { shell } = shellAt('meeting', { profile, paused: true, age: 18.5 }, false);
  const platform = {
    lock() {},
    menus() {},
    view: { width: 960, height: 540, ratio: 1 },
    pad: null,
    sound: { score() {} },
  } as unknown as Platform;
  const court = { canBoard: () => true, draw() {} } as never;
  const home = new HomeRoute(platform, () => Promise.resolve(court));
  home.enter(shell);
  await Promise.resolve();
  await Promise.resolve();
  home.step(shell, 0, []);
  home.step(shell, 57, []);
  home.step(shell, 0, [{ kind: 'key', key: 'n', code: 'KeyN', repeat: false, down: true } as never]);
  for (const seconds of [1.3, 1.6, 0.1]) home.step(shell, seconds, []);
  shell.take();
  shell.stepped(runAt('orbit', { profile }), [scene('orbit', 'meeting')]);
  assert.equal(shell.route, 'foundry');
  home.step(shell, 0.1, [], [{ kind: 'signPledge', faction: 'Dorset' } as never]);
  assert.match(JSON.stringify(shell.take()), /pledge/i);
});
