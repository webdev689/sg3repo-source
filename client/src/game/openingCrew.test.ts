import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { fileOf, shellAt } from './shellForTests.ts';

const intro = { seed: 0xbadc0ffe, vessel: '', livery: 2, commander: false };

test('the room assigns the same field ID before and after the rack, independently of local crew access', () => {
  const expected = fieldIdentity(fileOf({ intro }));
  assert.ok(expected.soldier);
  for (const online of [false, true]) {
    for (const armed of [false, true]) {
      const profile = fileOf({ intro, starter: armed ? 'Crimson' : '' });
      const { shell, said } = shellAt(armed ? 'breach' : 'search', { profile, context: 'deployment' }, online);
      shell.togglePause();
      const message = said.at(-1);
      assert.ok(message?.kind === 'menu' && message.menu?.kind === 'paused');
      const { menu } = message;
      assert.equal(menu.alias, profile.alias);
      assert.deepEqual(menu.soldier, expected.soldier);
      assert.equal(!!menu.primary, armed);
      assert.equal(menu.vesselName, 'Command vessel');
    }
  }
});

test('back on deck the commissioned ship and commander own the account, with no active field pack', () => {
  const registry = { ...intro, vessel: "Pilot's Rest", commander: true };
  const profile = fileOf({ intro: registry, save: 'orbit', cleared: true });
  const { shell, said } = shellAt('orbit', { profile });
  shell.togglePause();
  const message = said.at(-1);
  assert.ok(message?.kind === 'menu' && message.menu?.kind === 'paused');
  assert.equal(message.menu.soldier, undefined);
  assert.deepEqual(message.menu.commanderLook, profile.look);
  assert.equal(message.menu.canDress, true);
  assert.equal(message.menu.vesselName, registry.vessel);
  assert.equal(message.menu.social?.location, registry.vessel);
});
