// Use the actual workbench clock without requiring a browser or the optional range pack.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stand, seen, CY } = require('../kit/view.js');
const gun = require('../guns/firmament/gun.js');
const horizon = require('../guns/horizon/gun.js');
assert.equal(gun.variant & ~1, 2);
assert.equal(gun.fittings, horizon.fittings, 'Jovian optics and fittings must be shared');
assert.deepEqual(gun.eye, horizon.eye);
assert.equal(gun.aim, horizon.aim, 'A single Jovian iron is used in all views');
assert.equal(gun.clasps.length, 3);

const source = ['catalog', 'rig'].map((id) => fs.readFileSync(__dirname + '/../page/src/' + id + '.js', 'utf8'));
const { ARMORY, armoryRig } = new Function(
  'stand',
  'SKINS',
  'LOOKS',
  source.join('\n;') + '\nreturn {ARMORY, armoryRig}',
)(stand, [], []);
const no = () => false;
const fit = { mag: 0, frame: 0 };
const { reel } = armoryRig({
  $: () => ({}),
  fit,
  foundry: () => 'Jovian',
  heavy: no,
  rifle: no,
  shotgun: no,
  gun: () => ({ name: gun.name, moving: gun.moves }),
  stats: () => ARMORY.types[(gun.variant & ~1) + fit.frame],
});

const cues = { latch: 149, empty: 338, rise: 418, seat: 662, home: 930 };
for (const [frame, ms] of [1800, 2400].entries()) {
  fit.frame = frame;
  for (fit.mag = 0; fit.mag < 3; fit.mag++) {
    const duration = ms * (fit.mag === 2 ? 0.75 : 1);
    const cuts = {};
    let t = 0;
    for (const [pose, , , hold] of reel()) {
      cuts[pose] ??= t;
      assert(hold >= duration * 0.034 - 1e-6, pose + ' too short to read');
      t += hold;
    }
    assert(Math.abs(t - duration) < 1e-6, 'incorrect reload duration');
    for (const [pose, cue] of Object.entries(cues))
      assert(Math.abs(cuts[pose] - (duration * cue) / 1000) < 1, pose + ' out of sync');
  }
}

assert.deepEqual(gun.moves.reload.at(-1).slice(0, 3), ['home', 'in', 'own']);
for (const [pose] of gun.moves.reload) {
  const at = stand(gun.moves.poses[pose]);
  for (const [barrel, tip] of Object.entries(gun.tips)) {
    const [, y, depth] = seen(at, [0, 0, tip]);
    assert(depth > 0 && y > CY && y < 108, pose + ' raised or lost the muzzle with ' + barrel);
  }
}
console.log('Firmament reload: six timings, clear muzzle and shared Jovian fittings');
