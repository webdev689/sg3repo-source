import assert from 'node:assert/strict';
import { test } from 'node:test';
import { captionRows } from './captions.ts';
test('captions wrap long unbroken words, preserve code points and never start with an empty row', () => {
  const ctx = { measureText: (value: string) => ({ width: [...value].length }) as TextMetrics };
  assert.deepEqual(captionRows(ctx, '  four   five  ok ', 9), ['four five', 'ok']);
  const text = '✶🛰'.repeat(40) + ' to command';
  for (const width of [5, 9, 37, 95]) {
    const rows = captionRows(ctx, text, width);
    assert.equal(rows.join('').replaceAll(' ', ''), text.replaceAll(' ', ''));
    assert.ok(
      rows.every(
        (row) => row.length && [...row].length <= width && decodeURIComponent(encodeURIComponent(row)) === row,
      ),
    );
  }
});
