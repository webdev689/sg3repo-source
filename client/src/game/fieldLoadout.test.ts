import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionFrom } from '../rules/mission.ts';
import { shellAt } from './shellForTests.ts';

test('the inspector fits a primary while the room is paused and resumes without eating the first shot', () => {
  const wasm = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  const room = missionFrom(wasm);
  room.make(
    { version: 3, alias: 'Returned', save: 'breach', starter: 'Crimson' },
    { assist: false, story: false, steady: false },
    1847,
  );
  room.tick({ acts: ['begin'] });
  for (let i = 0; i < 180 && room.state()?.step === 'crossing'; i++) room.tick();
  room.events(); // Drain the title and crossing hooks before opening the field menu.
  const initial = room.state()!;
  const { shell, score } = shellAt('breach', { ...initial, context: 'deployment' });
  shell.togglePause();
  room.tick(shell.take());
  assert.equal(room.state()?.paused, true);
  shell.stepped({ ...room.state()!, context: 'deployment' }, room.events());
  const selection = { foundry: 'Dorset', variant: 8, sight: 0 } as const;
  shell.choose({ kind: 'armory', selection });
  const accepted = shell.take();
  assert.deepEqual(accepted.acts, [{ armory: selection }, 'pause']);
  room.tick(accepted);
  assert.equal(room.state()?.paused, false);
  assert.equal(room.state()?.armory?.weapon, 'Marshal');
  assert.deepEqual(room.profile()?.armory, selection);
  for (let i = 0; i < 20; i++) room.tick();
  room.tick({ fire: true });
  assert.equal(room.state()?.armory?.rounds, 5);
  shell.stepped({ ...room.state()!, context: 'deployment' }, room.events());
  assert.ok(score.some((item) => item.kind === 'fx' && item.voice === 'fireMarshal0'));
  for (let i = 0; i < 60; i++) room.tick();
  room.tick({ acts: ['blade'] });
  shell.stepped({ ...room.state()!, context: 'deployment' }, room.events());
  assert.ok(score.some((item) => item.kind === 'fx' && item.voice === 'bladeDrawDorset'));
});
