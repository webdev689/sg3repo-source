// Check the white upper, the socket and the support hand in the same space as
// the workbench. This test runs from source, without the range or baked art.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { carried, READY } = require('../kit/poses.js');
const { stand, seen, CY } = require('../kit/view.js');
const gun = require('../guns/warden/gun.js');
const horizon = require('../guns/horizon/gun.js');
assert.equal(gun.aim, horizon.aim);
assert.equal(gun.fittings, horizon.fittings);
assert.equal(gun.variant, 6);
const { poses, reload, pulled, fore, bounds } = gun.moves;
const source = ['catalog', 'skeleton', 'gun', 'rig'].map((id) =>
  fs.readFileSync(__dirname + '/../page/src/' + id + '.js', 'utf8'),
);
const { ARMORY, armoryRig, holdsOf, V } = new Function(
  'module',
  'stand',
  'SKINS',
  'LOOKS',
  source.join('\n;') + '\nreturn {ARMORY, armoryRig, holdsOf, V}',
)(undefined, stand, [], []);
const no = () => false;
const fit = { mag: 0, frame: 0 };
const { reel, ventCel } = armoryRig({
  $: () => ({}),
  fit,
  foundry: () => 'Jovian',
  heavy: no,
  rifle: no,
  shotgun: no,
  gun: () => ({ name: gun.name, moving: gun.moves }),
  stats: () => ARMORY.types[gun.variant + fit.frame],
});

// The bench scales all five sound cues with the frame and the light reservoir.
const cuts = new Map();
let tick = 0;
for (const [pose, cell, hand, hold] of reload) {
  assert(Number.isInteger(hold) && hold > 0, pose + ' needs a discrete hold');
  cuts.set(tick, { pose, cell, hand });
  tick += hold;
}
assert.equal(tick, 1000);
for (const cue of [152, 339, 421, 661, 924]) assert(cuts.has(cue), 'no exposure on cue ' + cue);
assert.deepEqual(poses[cuts.get(924).pose], READY);
for (const [frame, ms] of [1500, 1800].entries()) {
  fit.frame = frame;
  for (fit.mag = 0; fit.mag < 3; fit.mag++) {
    const duration = ms * (fit.mag === 2 ? 0.75 : 1);
    const frames = reel();
    assert.equal(frames.length, reload.length);
    // The range displays one picture per tick. Even the light magazine
    // must show the opened socket, the press and the catch in order.
    const showing = [];
    for (let i = 0; i < (duration * 15) / 1000; i++) {
      const at = (i * 1000) / 15;
      const index = ventCel(frames, at);
      assert.equal(ventCel(frames, at + 50), index, 'changed within a tick');
      showing.push(frames[index][0]);
    }
    const essential = [
      'dip',
      'roll',
      'split',
      'pop',
      'draw',
      'cast',
      'empty',
      'lift',
      'show',
      'align',
      'dock',
      'seat',
      'drive',
      'lock',
      'home',
    ];
    assert.deepEqual(
      [...new Set(showing)].filter((name) => essential.includes(name)),
      essential,
      duration + ' ms lost a beat',
    );
    for (const [i, [pose, , , hold]] of frames.entries()) {
      assert.equal(pose, reload[i][0]);
      assert(Math.abs(hold - (duration * reload[i][3]) / 1000) < 1e-6, pose + ' mistimed');
    }
  }
}

// film.rock rounds offsets to a tenth of a millimetre. Check the physical pin
// and the direction of the bore independently of the authored move offsets.
const pin = [0, -0.032, 0.65];
const point = ({ R, T }, p) =>
  V.add(
    T,
    R.map((row) => V.dot(row, p)),
  );
const same = (a, b, why) => assert(V.len(V.sub(a, b)) < 0.00015, why);
const socket = [0, 0, 0.245];
const anchors = gun.clasps.map((_, i) => holdsOf(gun, i).mag.mid);
assert.equal(anchors.length, 3);
const stroke = { pop: 0.052, draw: 0.147, align: 0.155, dock: 0.077 };
let lastX = Infinity,
  lastY = Infinity;
for (const [t, { pose, cell, hand }] of cuts) {
  const body = stand(poses[pose]);
  const angle = poses[pose].pull || 0;
  const top = angle ? carried(body, fore(angle)) : body;
  // Check the upper in gun space too. The march box used to clip the
  // near edge of the socket at full travel, even with the camera in bounds.
  const local = carried({ R: stand().R, T: [0, 0, 0] }, fore(angle));
  const rim = point(local, [0, 0.037, 0.2]);
  assert(rim[1] < bounds[4], pose + ' clips the ceramic lip');
  for (const [barrel, z] of Object.entries(gun.tips)) {
    const [, y, depth] = seen(top, [0, 0, z]);
    assert(depth > 0 && y > CY && y < 108, pose + ' lost or raised ' + barrel);
  }
  const a = (angle * Math.PI) / 180;
  same(point(top, pin), point(body, pin), pose + ' hinge slipped');
  const axis = top.R.map((r) => r[2]);
  same(
    axis,
    body.R.map((r) => Math.cos(a) * r[2] - Math.sin(a) * r[1]),
    pose + ' tilted off axis',
  );
  if (t >= 152 && t <= 661) assert(angle > 0, pose + ' closed during the exchange');
  if (t >= 339 && t < 421) {
    assert(!cell && !hand, pose + ' must expose the empty socket');
    continue;
  }
  assert(cell && pulled[cell], pose + ' missing reservoir');
  const reservoir = carried(body, pulled[cell]);
  const [x, y] = seen(reservoir, gun.mounts.well);
  if (t >= 152 && t < 339) {
    assert.equal(hand, null, pose + ' must clear the ejection path');
    assert(x < lastX, pose + ' reversed ejection');
    lastX = x;
  }
  if (t >= 421 && t < 661) {
    assert.equal(hand, 'mag', pose + ' lost the fresh cell');
    // Approach from below the socket. A wide lateral sweep forces the
    // support wrist outside the picture before the cartridge lines up.
    const [lipX] = seen(top, [0, 0, 0.202]);
    assert(x < lipX && lipX - x < 34, pose + ' too far from the socket');
    if (pose === 'lift') assert(y >= 106, 'fresh cell must enter from below');
    assert(y < lastY, pose + ' reversed the hand approach');
    lastY = y;
  }
  // Carry the hinge shut with the same hand. Returning to the fore-end
  // during the swing took the fingers straight through the moving jacket.
  if (t >= 661 && angle) assert.equal(hand, 'cap', pose + ' released the rim early');
  if (pose === 'lock') {
    assert.deepEqual(hand[0], ['drive', 'drive', 'cap']);
    assert.deepEqual(hand[1], ['catch', 'in', 'back']);
    assert(hand[2] > 0 && hand[2] < 0.5, 'lock skipped the release');
  }
  if (angle) assert.equal(poses[pose].lift, 1, pose + ' keeper still engaged');
  // While any part of the cartridge runs in the socket it can only move
  // along the open bore. A reversed pitch sign pushes it through the lip.
  const seat = point(top, socket);
  const offset = V.sub(seat, point(reservoir, gun.mounts.well));
  const gap = V.dot(offset, axis);
  if (t < 152 || t >= 661) {
    for (const p of anchors) same(point(reservoir, p), seat, pose + ' clasp left the socket');
  } else if (pose in stroke) {
    assert(Math.abs(gap - stroke[pose]) < 0.00015, pose + ' incorrect travel');
    assert(gap > 0, pose + ' crossed the seat');
    same(offset, V.mul(axis, gap), pose + ' crossed the lip');
    same(
      reservoir.R.map((r) => r[2]),
      axis,
      pose + ' tilted in the socket',
    );
  } else {
    assert(gap > 0.14, pose + ' turned before clearing the socket');
  }
}
console.log('Warden reload: five cues, six timings and a pinned single socket');
