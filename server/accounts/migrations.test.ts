import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// The deploy sends each file whole, and D1 splits it into statements itself. That splitter has been reported to take
// the END of a CASE for the trigger's own, so a body keeps to plain statements: iif() for a choice, comments above.
test("every trigger's body is one the live database can split", () => {
  const files = new URL('migrations/', import.meta.url);
  for (const name of readdirSync(files).filter((file) => file.endsWith('.sql'))) {
    const sql = readFileSync(new URL(name, files), 'utf8');
    assert.ok(!sql.includes('\r'), name);
    const triggers = sql.match(/^CREATE TRIGGER[^]*?^END;$/gm) ?? [];
    assert.equal(triggers.length, sql.match(/^CREATE TRIGGER/gm)?.length ?? 0, name);
    for (const trigger of triggers) {
      assert.match(trigger, /\bBEGIN\n/, name);
      assert.doesNotMatch(trigger, /\bCASE\b|--|\/\*/i, name);
    }
  }
});
