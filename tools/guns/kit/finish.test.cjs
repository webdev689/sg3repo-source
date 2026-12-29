// The workbench's fitting owner survives a depth merge and the atlas export.
'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');

const files = ['page/src/view', 'page/src/kit', 'page/src/finish', 'page/src/skin', 'page/src/stack', 'kit/model-icon'];
const kit = new Function(
  'module',
  files.map((file) => readFileSync(join(__dirname, '..', file + '.js'), 'utf8')).join('\n;') +
    '\nreturn {open,join,builtIn,skinned,stack,stand,modelIcon};',
)();
const makers = ['Dorset', 'Crimson', 'Saturnian', 'Jovian'];
const pack = (keys) => ({
  box: [0, 0, keys.length, 1],
  px: Buffer.from(keys.flatMap((k) => [0x80 | k, 15, 26, 40])).toString('base64'),
});

test('aimed and carried optics keep the lens and markings under a live or static finish', () => {
  const pane = pack([0, 1, 5, 0, 6, 5, 4, 3]);
  const closed = pack([1, 4, 0, 3, 0, 6, 1, 4]);
  const rail = kit.open(pack([]));
  for (const [optic, owners] of [
    [pane, [2, 2, 1, 1, 1, 1, 2, 1]],
    [closed, [2, 2, 1, 1, 1, 1, 2, 2]],
  ]) {
    for (const layer of [kit.open(optic, true), kit.builtIn(kit.open(optic), rail)]) {
      const fitting = kit.join([rail, layer]);
      assert.deepEqual([...fitting.own.slice(0, 8)], owners);
      for (const maker of makers) {
        const draw = (coat, log) =>
          new Uint32Array(kit.stack(fitting, null, null, coat, kit.stand(), 192, 1, 0, log).buffer);
        const original = draw(kit.skinned(0, 0, maker));
        const painted = draw(kit.skinned(4, 0, maker));
        const log = [];
        const moving = draw(kit.skinned(0, 5, maker), log);
        const redrawn = log.filter((_, i) => i % 6 === 0);
        for (const [i, owner] of owners.entries()) {
          assert.equal(painted[i] !== original[i], owner === 2);
          assert.equal(redrawn.includes(i), owner === 2);
          if (owner === 1) assert.equal(moving[i], original[i]);
        }
      }
    }
  }
});

test('the two inventory projections tint encoded optic metals 10–12, leaving the pane and dot fixed', () => {
  const row = (h) => {
    const data = [6, 1, ...[10, 11, 12, 5, 6].flatMap((k) => [(k << 4) | 8, 0]), ...Array(2 * (h - 1)).fill(0)];
    return { cx: 0, cy: 0, pitch: 1, z0: 0, zStep: 1, data: Buffer.from(data).toString('base64') };
  };
  const icon = kit.modelIcon({ R: kit.stand().R, rows: { '2-0-0-0': [row(56), row(28)] } });
  const fit = { sight: 2, barrel: 0, grip: 0, mag: 0 };
  for (const maker of makers)
    for (const small of [false, true]) {
      const draw = (colour) =>
        new Uint32Array(icon({ coat: kit.skinned(colour, 0, maker), step: 0 }, fit).px(small).buffer);
      const base = draw(0),
        painted = draw(2);
      for (let i = 1; i <= 5; i++) assert.equal(base[i] !== painted[i], i <= 3);
    }
});
