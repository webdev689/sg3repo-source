import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionFrom } from '../rules/mission.ts';
import { hear } from './controls.ts';
import { key, shellAt, VIEW } from './shellForTests.ts';

const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

test('a tapped Q keeps the list open until each quick call passes the live mission’s arm and throw checks', () => {
  for (const row of [1, 2, 3]) {
    const mission = missionFrom(module);
    mission.make(
      { version: 3, alias: 'Mercer', planet: 'Raum', starter: 'Dorset', save: 'pad' },
      { steady: false, assist: false, story: false },
      1847,
    );
    mission.tick({ acts: ['begin'] });
    for (let i = 0; i < 300 && mission.state()?.step !== 'pad'; i++) mission.tick();
    assert.equal(mission.state()?.step, 'pad');
    mission.events();
    const { shell } = shellAt('pad', mission.state()!, false);
    const tick = () => {
      mission.tick(shell.take());
      const run = mission.state()!;
      shell.stepped(run, mission.events());
      return run;
    };
    const code = String(row);
    hear(shell, [key('q'), key('q', false)], VIEW);
    assert.equal(tick().support?.flight, null);
    assert.equal(shell.orbitalsOpen, true);
    hear(shell, [key(code), key(code, false)], VIEW);
    assert.equal(shell.quick.pendingCast, true);
    const armed = tick();
    assert.equal(shell.quick.pendingCast, true);
    assert.equal(armed.support?.selected, row + 1);
    assert.equal(armed.support?.flight, null);
    const cast = tick();
    assert.equal(shell.quick.pendingCast, false);
    assert.equal(cast.support?.flight?.slot, row + 1);
    assert.equal(cast.gun, armed.gun);
    assert.equal(shell.orbitalsOpen, false);
    assert.deepEqual(shell.take(), {});
    for (let i = 0; i < 144; i++) mission.tick();
    assert.equal(mission.state()?.support?.impact?.slot, row + 1);
    assert.equal(mission.state()?.support?.flight, null);
  }
});
