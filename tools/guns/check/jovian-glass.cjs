// Check the packed workbench layers before the hand or outline can mask a gap.
'use strict';
const assert = require('node:assert/strict');
const { open } = require('../page/src/kit.js');
const { LENS, W } = require('../kit/ink.js');
const { GUNS, stand, seen } = require('./core.cjs');
const { READY } = require('../kit/poses.js');

const glass = (part) => open(part).k.filter((k) => k === LENS).length;
for (const id of ['horizon', 'firmament', 'warden', 'oracle', 'undertow']) {
  const { parts, aims, mounts, ready } = GUNS[id];
  assert.equal(glass(parts.optic), 0, id + ' transparent Sounder at the ready');
  assert(glass(aims.optic) > 1500 && glass(aims.dot) > 1000, id + ' blocked aiming window');

  // A line through the outer edge of the glass meets the guard behind it.
  // A line through the centre still meets clear glass.
  const dot = open(parts.dot);
  for (const x of [0, 0.017]) {
    const p = [x, 0.061, 0.052].map((v, i) => v + mounts.rail[i]);
    const [u, v] = seen(stand(ready || READY), p).map(Math.floor);
    const i = v * W + u;
    assert(dot.z[i] > 0, id + ' missing Tide pane');
    assert.equal(dot.k[i] === LENS, x === 0, id + ' incorrect Tide guard occlusion');
  }
}

const { parts, aims } = GUNS.oracle;
const [, , width, height] = parts.scope.box;
assert(width <= 43 && height <= 35 && width > 30 && height > 25, 'Parallax housing size');
assert(glass(aims.scope) > 3900, 'Parallax lost its full aiming aperture');
for (const id of ['iron', 'rail']) {
  // Grazing rays beside the foredeck used to run out of steps here.
  const { z } = open(parts[id]);
  for (let y = 62; y <= 65; y++) assert(z[y * W + 102] > 1, 'Oracle ' + id + ' broken lance on row ' + y);
}
console.log('Jovian sights: five ready and aimed views, Parallax size and Oracle barrel coverage');
