// Check the workbench clock and the hand's path without a bake or the optional range pack.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { carried, READY } = require('../kit/poses.js');
const { stand, seen, mul, turned, CY } = require('../kit/view.js');
const gun = require('../guns/horizon/gun.js');
const { poses, pulled, reload } = gun.moves;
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
  stats: () => ARMORY.types[gun.variant + fit.frame],
});

// The latch, clear, fresh, seated and rest cues scale with the whole exchange.
for (const [frame, ms] of [1500, 1520].entries()) {
  fit.frame = frame;
  for (fit.mag = 0; fit.mag < 3; fit.mag++) {
    const duration = ms * (fit.mag === 2 ? 0.75 : 1);
    const cuts = {};
    let t = 0;
    for (const [pose, , , hold] of reel()) {
      cuts[pose] ??= t;
      assert(hold >= duration * 0.042 - 1e-6, pose + ' too short to read');
      t += hold;
    }
    assert(Math.abs(t - duration) < 1e-6, 'incorrect reload duration');
    for (const [pose, fraction] of Object.entries({ latch: 0.156, empty: 0.34, rise: 0.426, seat: 0.66, home: 0.915 }))
      assert(Math.abs(cuts[pose] - duration * fraction) < 1, pose + ' out of sync');
  }
}

assert.deepEqual(poses.home, READY);
assert.deepEqual(reload.at(-1).slice(0, 3), ['home', 'in', 'own']);
for (const [pose, cell, hand] of reload) {
  for (const tip of Object.values(gun.tips)) {
    const [, y, depth] = seen(stand(poses[pose]), [0, 0, tip]);
    assert(depth > 0 && y > CY && y < 108, pose + ' raised or lost the muzzle');
  }
  if (cell !== 'in') assert.equal(hand, cell === null ? null : 'mag', pose + ' lost the reservoir');
}

// A fresh cell comes from farther left than the discarded one and rises into view before docking.
for (const { mid } of gun.clasps) {
  const anchor = mid.map((v, i) => v + gun.mounts.well[i]);
  const path = {};
  for (const [pose, cell, hand] of reload)
    if (hand === 'mag') path[pose] = seen(carried(stand(poses[pose]), pulled[cell]), anchor);
  assert(path.cast[1] > 108 && path.rise[1] > 108 && path.rise[0] < path.cast[0] - 10, 'cell bounced back');
  assert(path.show[1] < 98 && path.show[0] < path.line[0] && path.line[0] < path.seat[0], 'hidden replacement');
}

// Existing four- and five-value moves retain their rotations. A yawed cell must
// hit its screen target with its actual face turned toward the player.
const at = stand(poses.show);
const film = require('../kit/film.js')({}, [], [0, -0.13, -0.175]);
for (const turn of [[12], [12, 35], [12, 35, -42]]) {
  const [tilt, roll = tilt / 2, yaw = 0] = turn;
  const held = carried(at, film.seen(poses.show, 65, 82, 0.32, ...turn));
  assert.deepEqual(held.R, mul(at.R, turned([yaw, tilt, roll])));
  const [x, y, z] = seen(held, [0, -0.13, -0.175]);
  assert(Math.hypot(x - 65, y - 82) < 0.1 && Math.abs(z - 0.32) < 0.0001, 'rotated cell missed its anchor');
}
console.log('Horizon reload: six timings, clear muzzle, rear exchange and legacy rotations');
