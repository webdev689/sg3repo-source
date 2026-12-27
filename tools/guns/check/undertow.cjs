// Exercise the real rig and frame clock from source. No baked sprites or range pack are required.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stand, seen, CY } = require('../kit/view.js');
const { carried } = require('../kit/poses.js');
const { eyes } = require('../kit/aimed.js');
const { KIT } = require('../page/src/kit.js');
const mags = require('../kit/mags.js');
const gun = require('../guns/undertow/gun.js');
const marshal = require('../guns/marshal/gun.js');
const horizon = require('../guns/horizon/gun.js');
const { poses, pulled, reload } = gun.moves;

assert.equal(gun.pistol, true);
assert.equal(gun.variant, 8);
assert.deepEqual(stand(gun.ready), stand(marshal.ready), 'pistol ready perspective');
assert.deepEqual(gun.mounts.hand, marshal.mounts.hand, 'pistol hand contacts');
assert.deepEqual(eyes(gun).iron, [0, 0.058, -0.198], 'its own sight');
assert.deepEqual(Object.keys(gun.fittings).sort(), ['brake', 'dot', 'optic', 'silencer']);
for (const glass of ['dot', 'optic'])
  assert.equal(gun.fittings[glass], horizon.fittings[glass], glass + ' must use the Jovian model');
assert.deepEqual(gun.mounts.muzzle, marshal.mounts.muzzle);
assert.equal(gun.tips.Basic, 0.424);
for (const { name, parts } of KIT.barrel.slice(1)) {
  const key = parts[0];
  assert.equal(gun.fittings[key], horizon.fittings[key], name + ' must use the Jovian model');
  const end = horizon.tips[name] - horizon.mounts.muzzle[2] + gun.mounts.muzzle[2];
  assert(Math.abs(gun.tips[name] - end) < 1e-6, name + ' shot origin off the barrel');
}

const source = ['catalog', 'skeleton', 'gun', 'rig'].map((id) =>
  fs.readFileSync(__dirname + '/../page/src/' + id + '.js', 'utf8'),
);
const { ARMORY, armoryRig, holdsOf, box } = new Function(
  'module',
  'stand',
  'SKINS',
  'LOOKS',
  source.join('\n;') + '\nreturn {ARMORY,armoryRig,holdsOf,box}',
)(undefined, stand, [], []);
assert.equal(ARMORY.founders.Jovian.arms[gun.variant >> 1], gun.name);
const no = () => false;
const fit = { frame: 0, mag: 0 };
const stats = () => ARMORY.types[gun.variant + fit.frame];
const { reel, ventCel } = armoryRig({
  $: () => ({}),
  fit,
  foundry: () => 'Jovian',
  heavy: no,
  rifle: no,
  shotgun: no,
  sidearm: () => true,
  gun: () => ({ ...gun, moving: gun.moves }),
  stats,
});

// Check the two contact envelopes in the same coordinates the hand solver uses.
// Both must enter the top socket, but only the nine-round cap fills the extra height and length.
assert.equal(gun.clasps.length, 2);
assert(
  gun.mounts.well[1] > 0 && gun.mounts.well[2] > gun.mounts.hand[2],
  'reservoir must sit above and forward of the grip',
);
const clasps = gun.clasps.map((clasp) => ({ ...clasp, gap: new Function('box', 'return ' + clasp.gap)(box) }));

// Bank positions are thousandths of the selected frame's duration.
const cues = [
  [152, 'open', 'in'], // unlock
  [193, 'open', 'pop'],
  [251, 'open', 'past'],
  [421, 'open', 'fresh'],
  [596, 'open', 'slide'],
  [661, 'strike', 'in'], // seating impact
  [719, 'shut', 'in'],
  [924, 'home', 'in'],
];
for (const [frame, rounds] of [6, 9].entries()) {
  fit.mag = fit.frame = frame;
  assert.equal(stats().mag, rounds);
  const duration = [1800, 1500][frame];
  assert.equal(stats().reload * 1000, duration);
  const model = KIT.mag[fit.mag].part.split(' ')[1];
  assert.equal(+mags[model].LONG > 0.15, frame === 1);
  const hold = holdsOf({ ...gun, clasps }, fit.mag).mag;
  const [x, y, z] = gun.mounts.well;
  assert(hold.gap([x, y, z]) < 0, 'pack missed the socket');
  assert.equal(hold.gap([x, y + 0.016, z]) < 0, frame === 1, 'wrong chamber height');
  assert.equal(hold.gap([x, y, z + 0.0375]) < 0, frame === 1, 'wrong chamber length');

  const cells = reel();
  let ms = 0;
  const starts = cells.map((cell) => {
    const at = ms;
    assert(cell[3] > 0, 'empty exposure');
    ms += cell[3];
    return at;
  });
  assert(Math.abs(ms - duration) < 1e-6, 'wrong reload duration');
  const ticks = (duration * 15) / 1000;
  const visible = [];
  for (let tick = 0; tick < ticks; tick++) {
    const t = (tick * 1000) / 15;
    const index = ventCel(cells, t);
    assert.equal(ventCel(cells, t + 65), index, 'changed between exposures');
    visible.push(index);
  }
  assert.deepEqual(
    [...new Set(visible)],
    reload.map((_, i) => i),
    rounds + ' rounds dropped a pose',
  );
  for (const [cue, pose, pack] of cues) {
    const i = visible[Math.ceil((cue * ticks) / 1000)];
    assert.deepEqual(cells[i].slice(0, 2), [pose, pack], cue + ' missed its first available tick');
    assert(Math.abs(starts[i] - (cue * duration) / 1000) < 1e-6, pose + ' out of sync with ' + cue);
  }
}

// The latch moves independently. Registration holds from release until the seating impact.
const locked = stand(poses.set);
let time = 0;
for (const [name, pack, hand, hold] of reload) {
  const body = stand(poses[name]);
  if (time >= 152 && time < 661) assert.deepEqual(body, locked, 'receiver drift on ' + pack);
  if (time >= 421 && time <= 661) assert.equal(hand, 'mag', 'support hand off the fresh pack');
  if (pack) {
    const [x, y, depth] = seen(carried(body, pulled[pack]), gun.mounts.well);
    assert(depth > 0 && x > 0 && x < 192 && y > 0 && y < 108, pack + ' lost the reservoir');
  }
  for (const [barrel, tip] of Object.entries(gun.tips)) {
    const [x, y, depth] = seen(body, [0, 0, tip]);
    assert(depth > 0 && x > 0 && x < 192 && y > CY && y < 108, name + ' lost or raised ' + barrel);
  }
  time += hold;
}
assert.equal(time, 1000);
assert.deepEqual(stand(poses.home), stand(gun.ready));
assert.deepEqual(reload.at(-1).slice(0, 3), ['home', 'in', 'own']);
console.log(
  'Undertow: both frame reservoirs, pistol sight and barrel alignment, eight cues and held exchange at 15 Hz',
);
