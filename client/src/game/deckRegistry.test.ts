import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MODULE_ALLOY, modules, tiersOf } from '../platform/vesselModules.ts';
import { missionFrom } from '../rules/mission.ts';
import { fileOf, runAt, shellAt } from './shellForTests.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const PLAIN = { assist: false, story: false, steady: false };

test('a vessel in service is renamed and painted from its deck, or left as it was', () => {
  const intro = { seed: 742, vessel: 'Night Watch', livery: 5, commander: true };
  const profile = fileOf({ intro, cleared: true, save: 'orbit', pledge: 'Dorset' });
  const { shell, asked } = shellAt('orbit', { profile });
  shell.choose({ kind: 'commission', name: 'Early', livery: 1 });
  assert.deepEqual([shell.take(), shell.registry.age], [{}, undefined], 'the deck alone takes no registry');
  shell.registry.open();
  shell.stepped(runAt('orbit', { profile, t: 5 }), []);
  assert.equal(shell.registry.age, 2);
  shell.choose({ kind: 'livery', vessel: 'Far Meridian', livery: 30, modules: 0 });
  assert.deepEqual(shell.profile?.intro, { ...intro, vessel: 'Far Meridian', livery: 30, modules: 0 });
  shell.choose({ kind: 'resume' });
  assert.equal(asked.at(-1), 'lock true', 'the pointer is the deck’s again');
  assert.deepEqual([shell.route, shell.registry.age, shell.profile?.intro], ['', undefined, intro]);
  assert.deepEqual(shell.take(), {});
  shell.registry.open();
  shell.choose({ kind: 'livery', vessel: 'Far Meridian', livery: 30, modules: 0 });
  shell.choose({ kind: 'commission', name: 'Ab', livery: 30 });
  assert.equal(shell.route, 'commission', 'a refused name keeps the registry open');
  shell.choose({ kind: 'commission', name: 'Far Meridian', livery: 30 });
  assert.equal(shell.route, '');
  assert.equal(shell.profile?.intro?.vessel, 'Far Meridian', 'the old name never shows again before the room has it');
  assert.deepEqual(shell.take(), { acts: [{ commission: { name: 'Far Meridian', livery: 30 } }] });
  const kept = { ...profile, intro: { ...intro, vessel: 'Far Meridian', livery: 30 } };
  shell.stepped(runAt('orbit', { profile: kept }), []);
  assert.deepEqual(shell.profile, kept);
});

test('a module bought in orbit shows on the hull at once, with the registry still open and its paint unsaved', () => {
  const intro = { seed: 742, vessel: 'Night Watch', livery: 5, commander: true };
  const profile = fileOf({ intro, cleared: true, save: 'orbit', pledge: 'Dorset' });
  const { shell } = shellAt('orbit', { profile });
  shell.choose({ kind: 'module', module: 1 });
  assert.deepEqual(shell.take(), {}, 'the deck alone sells none');
  shell.registry.open();
  shell.choose({ kind: 'livery', vessel: 'Night Watch', livery: 9, modules: 2 });
  shell.choose({ kind: 'module', module: 1 });
  assert.deepEqual([shell.route, shell.profile?.intro], ['commission', { ...intro, livery: 9, modules: 2 }]);
  assert.deepEqual(shell.take(), { acts: [{ module: 1 }] });
  const kept = { ...profile, intro: { ...intro, modules: 2 } };
  shell.stepped(runAt('orbit', { profile: kept }), []);
  shell.choose({ kind: 'resume' });
  assert.deepEqual(shell.profile, kept);
});

test('the rules take the price the registry shows for each module, and refuse one Alloy less', () => {
  const orbit = (alloy: number) => {
    const intro = { seed: 1, vessel: 'Rook', livery: 0, commander: true, rack: 8 };
    const armory = { foundry: 'Dorset', variant: 8, sight: 0 };
    const file = { version: 3, save: 'orbit', cleared: true, alias: 'Kestrel', starter: 'Dorset', pledge: 'Dorset' };
    const mission = missionFrom(MODULE);
    mission.make({ ...file, armory, intro, haul: { bank: { alloy } } }, PLAIN, 1847);
    mission.tick({ acts: ['begin'] });
    for (let tick = 0; tick < 160 && mission.state()?.step === 'crossing'; tick++) mission.tick();
    assert.equal(mission.state()?.step, 'orbit');
    return mission;
  };
  for (const [index, { id }] of modules.entries()) {
    const [short, paid] = [orbit(MODULE_ALLOY - 1), orbit(MODULE_ALLOY)];
    for (const mission of [short, paid]) mission.tick({ acts: [{ module: index }] });
    assert.equal(short.state()?.saved?.intro?.modules, undefined);
    assert.equal(short.profile()?.haul?.bank.alloy, MODULE_ALLOY - 1);
    const kept = paid.state()?.saved;
    assert.deepEqual(tiersOf(kept?.intro?.modules), { ...tiersOf(), [id]: 1 });
    assert.equal(kept?.haul?.bank.alloy ?? 0, 0);
  }
});
