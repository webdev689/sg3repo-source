import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('a test of the staged art shows as skipped where there is none', () => {
  const files = globSync('client/src/**/*.test.ts').filter((file) =>
    /process\.env(?:\.|\[')STARGRIM_REFERENCE/.test(readFileSync(file, 'utf8')),
  );
  assert.ok(files.length > 0);
  for (const file of files) {
    const code = readFileSync(file, 'utf8');
    const kept = code.match(/^if \((?:stage|reference)\)/gm)?.length ?? 0;
    const said = code.match(/^(?:\} )?else test\(.*\{ skip: /gm)?.length ?? 0;
    assert.equal(kept, said, `${file}: give its if (stage) an else that skips a test, so that the log counts it`);
    assert.match(code, /skip: /, file);
  }
});
