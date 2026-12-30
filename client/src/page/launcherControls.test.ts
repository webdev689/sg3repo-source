import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { keyPresets, ordnanceModes } from '../platform/keyBindings.ts';
import { freshPrefs, readPrefs } from '../platform/fieldPreferences.ts';
import { pausedCard } from './menuPauseText.ts';
import { deployedAt } from './pausedForTests.ts';

// Launcher scripts are static, so compare their actual runtime choices against
// the rendered deployment table for every combination, including older saves.
test('launcher saves and labels match the deployed keyboard layout and ordnance mode', () => {
  const launcher = readFileSync(new URL('../../../site/launcher/launcher.js', import.meta.url), 'utf8');
  const settings = readFileSync(new URL('../../../site/launcher/settings.js', import.meta.url), 'utf8');
  const read = launcher.slice(launcher.indexOf('const fieldLayouts'), launcher.indexOf('function readLocal'));
  const table = settings.slice(settings.indexOf('function controlRows'), settings.indexOf('let bindingGroup'));
  const build = (saved: unknown) =>
    runInNewContext(read + table + '\n({ prefs: readGame(), choices: fieldChoices, rows: controlRows(readGame()) })', {
      PREFS: 'prefs',
      osReduce: { matches: false },
      get: () => saved,
    }) as { prefs: ReturnType<typeof freshPrefs>; choices: Record<string, Record<string, string>>; rows: string[][] };
  for (const stored of [null, { volume: 0.4 }, { volume: 0.5, keyPreset: 'toString', ordnanceMode: ['hold'] }]) {
    const game = readPrefs(JSON.stringify(stored), false);
    const { prefs } = build(stored);
    assert.equal(prefs.keyPreset, game.keyPreset);
    assert.equal(prefs.ordnanceMode, game.ordnanceMode);
  }
  for (const preset of keyPresets)
    for (const mode of ordnanceModes) {
      const saved = { ...freshPrefs(false), keyPreset: preset.id, ordnanceMode: mode.id };
      const { prefs, choices, rows } = build(saved);
      assert.equal(choices['keyPreset']![preset.id], preset.name);
      assert.equal(choices['ordnanceMode']![mode.id], mode.name);
      assert.equal(prefs.keyPreset, preset.id);
      assert.equal(prefs.ordnanceMode, mode.id);
      const html = pausedCard(deployedAt('operation', { tool: true, brought: [12] }), saved);
      const empty = pausedCard(deployedAt('operation', { utilityEmpty: true }), saved);
      assert.doesNotMatch(empty, /Use Medpatch \/ Inspect Utility|Repair Tool in hand/);
      const equipped = pausedCard(deployedAt('operation', { utilityEmpty: false }), saved);
      const utility = rows.find(([name]) => name === 'Use utility')![1]!;
      assert.ok(equipped.includes('Use Medpatch / Inspect Utility</th><td>' + utility + '</td>'));
      for (const label of [
        'Melee attack',
        'Draw / Sheathe blade',
        'Use utility',
        'Starfarer',
        'Call orbital',
        'Switch weapon',
        'Grenades hit / bounce',
      ]) {
        const row = rows.find(([name]) => name === label)!;
        const action = label === 'Use utility' ? 'Repair Tool in hand / Put away' : label;
        assert.ok(html.includes('>' + action + '</th><td>' + row[1] + '</td><td>' + row[2] + '</td>'), row.join(' / '));
      }
    }
});
