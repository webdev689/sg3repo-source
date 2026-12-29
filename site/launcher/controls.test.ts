import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** The controls listed between `from` and `end` in `file`: each one's action, then its keys and its buttons. */
function rowsOf(file: string, from: string, end: string): (readonly [string, string])[] {
  const code = readFileSync(new URL(file, import.meta.url), 'utf8');
  const list = code.slice(code.indexOf(from));
  // Pause on touch has a separate label in the city and aboard the vessel.
  const rows = list
    .slice(0, list.indexOf(end))
    .matchAll(/\[\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*(?:context [^?\n]+\? )?'([^']+)'/g);
  return [...rows].map(([, action = '', keys, buttons, touch]) => [action, `${keys} | ${buttons} | ${touch}`]);
}

test("the launcher's Controls page names no key or button the game's own Controls tab does not", () => {
  const game = rowsOf('../../client/src/page/menuPauseText.ts', 'function pauseControls', '\n}');
  const launcher = rowsOf('settings.js', 'const controls = [', '\n];');
  assert.ok(game.length > 40 && launcher.length >= 40, `${game.length} rows in the game, ${launcher.length} here`);
  const theirs = new Set(game.map(([, keys]) => keys));
  assert.deepEqual(
    launcher.filter(([, keys]) => !theirs.has(keys)),
    [],
  );
});

test('the launcher lists the same vessel, galaxy map and mission controls as the game', () => {
  const game = rowsOf('../../client/src/page/menuPauseText.ts', "group('Vessel', [", '\n    hint =');
  const launcher = rowsOf('settings.js', "['Vessel'],", '\n];');
  assert.ok(game.some(([action]) => action === 'Open Intel'));
  assert.ok(game.some(([action]) => action === 'Plan mission'));
  assert.deepEqual(launcher, game);
});
