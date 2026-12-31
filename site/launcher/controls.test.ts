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

// The dynamic field controls are compared at runtime against all three devices in launcherControls.test.ts.
test('the launcher lists the same vessel, galaxy map and mission controls as the game', () => {
  const game = rowsOf('../../client/src/page/menuPauseText.ts', "group('Vessel', [", '\n    hint =');
  const launcher = rowsOf('settings.js', "['Vessel'],", '\n}');
  assert.ok(game.some(([action]) => action === 'Open Intel'));
  assert.ok(game.some(([action]) => action === 'Plan mission'));
  assert.deepEqual(launcher, game);
});
