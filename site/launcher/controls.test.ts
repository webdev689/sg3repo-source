import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** The rows of the control list that `name` opens in `file`: action, keys, controller and touch. */
function rowsOf(file: string, name: string): string[] {
  const code = readFileSync(new URL(file, import.meta.url), 'utf8');
  const list = code.slice(code.indexOf(name));
  const rows = list.slice(0, list.search(/\n {0,2}(\];|return)/));
  return [...rows.matchAll(/'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',?\s*\]/g)].map(([, ...row]) =>
    row.join(' | '),
  );
}

test("each row of the launcher's Controls page is one of the game's own Controls tab", () => {
  const game = rowsOf('../../client/src/page/menuPauseText.ts', 'function pauseControls');
  const launcher = rowsOf('settings.js', 'const controls = [');
  assert.ok(game.length > 40 && launcher.length > 15, `${game.length} rows in the game, ${launcher.length} here`);
  // the launcher leaves out the keys that fire and aim for a player with no mouse
  const shorter = (row: string) => row.replace(' or J / K', '');
  assert.deepEqual(
    launcher.filter((row) => !game.map(shorter).includes(row)),
    [],
  );
});
