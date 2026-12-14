import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRST_WORN, type Worn, readWorn, wornText } from './worn.ts';

test("a figure's dress and sight cross the room and read back as written", () => {
  const worn: Worn = {
    dress: { body: 'unisex', skin: 'skin_deep', outfit: 'meridian', helmet: false },
    sight: 'optic',
  };
  assert.deepEqual(readWorn(wornText(worn)), worn);
});

test('each part another page names that this page does not know is the first figure’s, and text that is none is', () => {
  const read = readWorn(JSON.stringify({ skin: 'skin_fair', outfit: 'gown', helmet: 'yes', sight: 1, extra: true }));
  assert.deepEqual(read, { dress: { ...FIRST_WORN.dress, skin: 'skin_fair' }, sight: FIRST_WORN.sight });
  for (const none of ['', 'not json', 'null', '[1]', '7']) assert.deepEqual(readWorn(none), FIRST_WORN, none);
});
