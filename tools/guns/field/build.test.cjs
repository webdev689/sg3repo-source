// node --test tools/guns/field/build.test.cjs, without sampling any solids.
'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { materials, metalColour } = require('../../../client/src/platform/weaponEnamel.ts');
const { halves } = require('../page/src/finish.js');
const { fieldColour } = require('./build.cjs');

test('third-person steel, plate and grip match the shared finish at all sixteen kit levels', () => {
  for (const [i, row] of materials.entries()) {
    const k = [0, 1, 4][i % 3];
    for (const rgb of halves(row.split(' ').map((hex) => [...Buffer.from(hex, 'hex')]))) {
      const native = Buffer.from([...rgb, 255]).readUInt32LE();
      const result = fieldColour(k, rgb) >>> 0;
      assert.equal(result, metalColour(native));
      assert.notEqual(result, native);
    }
  }
});

test('glass, lights and trim keep their own ink even when a colour also occurs on steel', () => {
  const rgb = [6, 9, 12];
  assert.equal(fieldColour(0, rgb) >>> 0, metalColour(0xff0c0906));
  for (const k of [2, 3, 5, 6, 7, 8, 9, 10]) assert.equal(fieldColour(k, rgb) >>> 0, 0xff0c0906);
  assert.equal(fieldColour(0, [1, 2, 3]) >>> 0, 0xff030201);
});
