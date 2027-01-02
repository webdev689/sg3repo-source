import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { bindingKeys, keyPresets, ordnanceModes } from '../platform/keyBindings.ts';
import { freshPrefs, readPrefs } from '../platform/fieldPreferences.ts';
import { pausedCard, pauseControls } from './menuPauseText.ts';
import { deployedAt, pausedAt } from './pausedForTests.ts';

// The launcher ships as static scripts. Exercise their real reader, layout, reference and draft merge.
const launcher = readFileSync(new URL('../../../site/launcher/launcher.js', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../../../site/launcher/settings.js', import.meta.url), 'utf8');
const read = launcher.slice(launcher.indexOf('const fieldLayouts'), launcher.indexOf('function readLocal'));
const table = settings.slice(settings.indexOf('function controlRows'), settings.indexOf('let bindingGroup'));
const merge = settings.slice(settings.indexOf('function mergedPreferences'), settings.indexOf('let temporary'));
const build = (saved: unknown) =>
  runInNewContext(
    read +
      table +
      merge +
      '\n({prefs: readGame(), choices: fieldChoices, keys: launcherKeys(readGame()), rows: controlRows(readGame()), mergedPreferences})',
    {
      PREFS: 'prefs',
      osReduce: { matches: false },
      get: () => saved,
    },
  ) as {
    prefs: ReturnType<typeof freshPrefs>;
    choices: Record<string, Record<string, string>>;
    keys: ReturnType<typeof bindingKeys>;
    rows: string[][];
    mergedPreferences: <T>(saved: T, original: T, draft: T) => T;
  };

test('launcher reads the same keyboard shortcuts as the game, including older saves and invalid maps', () => {
  const edits = [
    { reload: 'L', unknown: 1 },
    { reload: 'L', melee: 'L' },
    { reload: 'L', melee: 'W' },
    { reload: 'L', jump: '<img>' },
    { reload: 'L', orders: '7' },
    { reload: 'L', orbitals: '0' },
    { reload: 'L', melee: ['F'] },
    { forward: '↑', lookUp: 'W', reload: ';' },
    null,
  ];
  for (const stored of [
    null,
    { volume: 0.4 },
    { volume: 0.5, keyPreset: 'toString', ordnanceMode: ['hold'] },
    ...edits.map((standard) => ({ volume: 0.4, customKeys: { standard } })),
  ]) {
    const game = readPrefs(JSON.stringify(stored), false);
    const { prefs, keys } = build(stored);
    assert.equal(prefs.keyPreset, game.keyPreset);
    assert.equal(prefs.ordnanceMode, game.ordnanceMode);
    assert.deepEqual({ ...keys }, bindingKeys(game));
  }
});

test('launcher labels match the rendered game controls across presets, equipment and input devices', () => {
  const customKeys = {
    standard: { forward: '↑', lookUp: 'W', reload: 'L', melee: 'E', interact: 'V', jump: 'N', orbitals: 'O' },
    close: { sprint: 'W', forward: 'Shift', orders: 'E', interact: 'T', switch: ';', primary: '9', inventory: 'O' },
    classic: { utility: 'R', reload: 'F', aim: 'J', fire: 'K', blade: 'G', grenade: 'Z', codex: 'L', fuse: '8' },
  };
  const runs = [
    deployedAt('operation', { tool: true, squad: true, canOrder: true, brought: [4, 12, 13] }),
    deployedAt('operation', { online: true }),
    pausedAt('chase'),
    pausedAt('hub', { context: 'city' }),
    pausedAt('hub', { context: 'vessel' }),
  ];
  for (const preset of keyPresets)
    for (const mode of ordnanceModes)
      for (const overrides of [{}, { customKeys }]) {
        const saved = { ...freshPrefs(false), keyPreset: preset.id, ordnanceMode: mode.id, ...overrides };
        const { prefs, choices, keys, rows } = build(saved);
        assert.equal(choices['keyPreset']![preset.id], preset.name);
        assert.equal(choices['ordnanceMode']![mode.id], mode.name);
        assert.equal(prefs.keyPreset, preset.id);
        assert.equal(prefs.ordnanceMode, mode.id);
        assert.deepEqual({ ...keys }, bindingKeys(saved));
        const empty = pausedCard(deployedAt('operation', { utilityEmpty: true }), saved);
        assert.doesNotMatch(empty, /Use Medpatch \/ Inspect Utility|Repair Tool in hand/);
        const equipped = pausedCard(deployedAt('operation'), saved);
        assert.ok(equipped.includes('Use Medpatch / Inspect Utility</th><td>' + keys.utility + '</td>'));
        for (const [kind, action] of [
          ['ammoCrate', 'Use Ammo Box'],
          ['medDrone', 'Launch Med Drone'],
          ['supportDrone', 'Launch Support Drone'],
        ] as const) {
          const device = { kind, grade: 1 as const, stock: 1, flying: false };
          const controls = pauseControls(deployedAt('operation', { device }), saved);
          assert.ok(controls.includes(action + '</th><td>' + keys.utility + '</td>'));
          assert.doesNotMatch(controls, /Use Medpatch|Repair Tool in hand/);
        }
        const aliases: Record<string, string> = {
          'Use utility': 'Repair Tool in hand / Put away',
          'Repair vehicle': 'Repair a vehicle',
          'Aim mission call': 'Aim the call',
        };
        assert.ok(rows.filter((row) => row.length > 1).length >= 50);
        for (const action of [
          'Move & hold / Focus fire',
          'Support / Carry order',
          'Text chat',
          'Vehicle camera',
          'Search / Mine',
          'To pack',
          'Take what fits',
          'Turn turret',
          'Steady gun',
        ])
          assert.ok(rows.some(([label]) => label === action));
        const [, keyboard, controller, finger] = rows.find(([label]) => label === 'Search / Mine')!;
        assert.deepEqual([keyboard, controller, finger], ['Hold ' + keys.interact, 'Hold A', 'Hold Use']);
        for (const [label, ...buttons] of rows)
          if (label === 'To pack' || label === 'Take what fits') assert.doesNotMatch(buttons.join(' '), /hold/i);
        assert.equal(rows.filter(([label]) => label === 'Carry / Set down').length, 2);
        for (const touch of [false, true]) {
          const html = runs.map((run) => pauseControls({ ...run, touch }, saved)).join('');
          const intro = pauseControls(
            pausedAt('search', { touch, rescue: { order: '', action: '', hint: '' } }),
            saved,
          );
          let section = '';
          for (const [label = '', key, pad, finger] of rows) {
            if (key === undefined) {
              section = label;
              continue;
            }
            const action = aliases[label] ?? label;
            const cell = '>' + action + '</th><td>' + (touch ? finger : key) + '</td><td>' + pad + '</td>';
            assert.ok((section === 'Intro rescue' ? intro : html).includes(cell), cell);
          }
        }
      }
});

test('changing a launcher preset or volume preserves a newer key edit in another tab', () => {
  const before = { volume: 0.8, customKeys: { standard: { reload: 'L' } } };
  const { prefs, mergedPreferences } = build(before);
  const current = build({ volume: 0.7, customKeys: { standard: { reload: 'N' }, close: { reload: 'O' } } }).prefs;
  const edited = mergedPreferences({ ...current }, prefs, { ...prefs, volume: 0.2, keyPreset: 'close' as const });
  assert.deepEqual(edited.customKeys, current.customKeys);
  assert.equal(edited.volume, 0.2);
  assert.equal(bindingKeys(edited).reload, 'O');
});
