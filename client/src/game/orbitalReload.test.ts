// Exercise the full path from a shortcut through the mission clock and back to the local sound track.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { landed } from './deploymentForTests.ts';
import { controls, hear } from './controls.ts';
import { key, padOf, shellAt, VIEW } from './shellForTests.ts';

const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

function deployed() {
  const armory = { foundry: 'Dorset', variant: 4, sight: 0 };
  const file = {
    version: 3,
    alias: 'Mercer',
    save: 'orbit',
    cleared: true,
    intro: { seed: 1, vessel: 'Iron Vow', livery: 0, commander: true, rack: 8 },
    starter: 'Dorset',
    armory,
  };
  const { rules } = landed(module, file, ['supply', 'boost', 'gatling', 'artillery']);
  const { shell, score } = shellAt('operation', rules.state()!, false);
  const tick = (fire = false) => {
    rules.tick({ fire, ...shell.take() });
    const run = rules.state()!;
    shell.stepped(run, rules.events());
    return run;
  };
  const wait = (times: number) => {
    for (let i = 0; i < times; i++) tick();
    return rules.state()!;
  };
  const heard = () => score.flatMap((cue) => (cue.kind === 'fx' && cue.voice.startsWith('reload') ? [cue.voice] : []));
  const press = (k: string, down = true) => hear(shell, [key(k, down)], VIEW);
  return { shell, tick, wait, heard, press };
}

test('an empty Longwatch cannot keep reloading behind the orbital list, held supply beacon or throw', () => {
  const { tick, wait, heard, press } = deployed();
  let run = tick(true);
  assert.equal(run.armory?.weapon, 'Longwatch');
  for (let i = 0; run.action !== 'reload' && i < 480; i++) run = tick(true);
  assert.equal(run.action, 'reload');
  assert.equal(run.armory!.rounds, 0);
  const before = wait(3).armory!.reserve;
  assert.equal(heard().length, 1);
  press('q');
  assert.equal(tick().action, 'orbitals');
  assert.equal(heard()[1], 'reloadCut');
  assert.equal(wait(150).action, 'orbitals');
  press('1');
  press('q', false);
  assert.equal(wait(150).support?.selected, 2);
  press('1', false);
  assert.equal(tick().support?.flight?.slot, 2);
  const throwing = wait(30);
  assert.equal(throwing.action, 'throw');
  assert.deepEqual([throwing.armory!.rounds, throwing.armory!.reserve], [0, before]);
  assert.equal(heard().length, 2);
  const after = wait(210);
  assert.equal(after.action, 'idle');
  assert.equal(after.armory!.rounds, after.armory!.mag);
  assert.equal(after.armory!.reserve + after.armory!.rounds, before);
  assert.equal(heard().length, 3, 'exactly one automatic reload after the throw');
});

test('a cancelled selector respects the manual magazine commit and leaves the call unspent', () => {
  for (const committed of [false, true]) {
    const { shell, tick, wait, press } = deployed();
    let run = tick(true);
    assert.equal(run.armory?.weapon, 'Longwatch');
    for (let i = 0; run.action !== 'fire' && i < 120; i++) run = tick(true);
    assert.equal(run.action, 'fire');
    wait(75);
    press('r');
    press('r', false);
    run = tick();
    assert.equal(run.action, 'reload');
    // A fitted Longwatch commits on the last tick of the reload. Open the list
    // on either side of that tick, including the last opportunity to interrupt.
    const { commit, reload } = run.armory!;
    assert.equal(commit, reload);
    const previous = run.act;
    run = tick();
    const step = run.act - previous;
    assert.ok(step > 0);
    for (let i = 0; run.action === 'reload' && run.act + step < commit - 1e-7 && i < 240; i++) run = tick();
    assert.equal(run.action, 'reload');
    assert.ok(run.act < commit && run.act + step >= commit - 1e-7);
    if (committed) {
      run = tick();
      // Decimal reload durations can fall just beyond an exact number of ticks.
      if (run.action === 'reload') run = tick();
      assert.equal(run.action, 'idle');
    }
    const rounds = run.armory!.rounds;
    assert.equal(rounds === run.armory!.mag, committed);
    controls(shell, padOf([12]));
    assert.equal(wait(120).action, 'orbitals');
    controls(shell, null);
    run = wait(60);
    assert.equal(run.action, 'idle');
    assert.equal(run.armory!.rounds, rounds);
    assert.equal(run.support?.selected, 0);
    assert.equal(run.support?.flight, null);
    assert.equal(run.brought!.find(({ slot }) => slot === 2)?.ready, true);
    assert.equal(tick(true).action, 'fire');
  }
});

test('a focus loss between key release and the throw puts the beacon away without spending a crate', () => {
  const { shell, tick, wait, press } = deployed();
  press('q');
  press('1');
  assert.equal(tick().support?.selected, 2);
  press('1', false);
  hear(shell, [{ kind: 'blur' }], VIEW);
  assert.equal(tick().support?.selected, 0);
  const after = wait(80);
  assert.equal(after.action, 'idle');
  assert.equal(after.support?.flight, null);
  assert.ok(after.brought?.find(({ slot }) => slot === 2)?.ready);
});
