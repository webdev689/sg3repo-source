// Exercise the real rig and frame clock from source. No baked sprites or range pack are required.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stand, seen, CX, CY, F } = require('../kit/view.js');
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
assert.deepEqual(eyes(gun).iron, [0, 0.071, -0.198], 'its own sight');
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

const source = ['catalog', 'skeleton', 'gun', 'hand', 'grip', 'moves', 'rig'].map((id) =>
  fs.readFileSync(__dirname + '/../page/src/' + id + '.js', 'utf8'),
);
const { ARMORY, armoryRig, holdsOf, box, tube, regrip, GRIP, ELBOW, eyed, HOLD, HAND, FRAME, handRow, V } =
  new Function(
    'module',
    'stand',
    source.join('\n;') +
      '\nreturn {ARMORY,armoryRig,holdsOf,box,tube,regrip,GRIP,ELBOW,eyed,HOLD,HAND,FRAME,handRow,V}',
  )(undefined, stand);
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
const contacts = (weapon) =>
  weapon.clasps.map((clasp) => ({
    ...clasp,
    gap: new Function('box', 'tube', 'return ' + clasp.gap)(box, tube),
  }));
const clasps = contacts(gun);

// Bank positions are thousandths of the selected frame's duration.
const cues = [
  [152, 'open', 'in'], // unlock
  [193, 'pop', 'pop'],
  [251, 'open', 'past'],
  [421, 'sunk', 'fresh'],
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

let time = 0;
for (const [name, pack, hand, hold] of reload) {
  const body = stand(poses[name]);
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
// Check the actual shoulder and wrist solution on each fresh and spent reservoir.
// The shader row has projected x/y and depth relative to the grasp, scaled by F.
for (const id of ['undertow', 'horizon', 'firmament', 'oracle', 'warden']) {
  const weapon = require('../guns/' + id + '/gun.js');
  const fitted = { ...weapon, clasps: contacts(weapon) };
  const { poses, pulled, reload } = weapon.moves;
  for (const [index, clasp] of fitted.clasps.entries()) {
    const grip = regrip(GRIP, GRIP.from, clasp.move, ELBOW, holdsOf(fitted, index).mag);
    if (id === 'undertow') assert(grip.at[1] > weapon.mounts.well[1], 'palm covers the valve under the cap');
    for (const [pose, pack, hand] of reload) {
      if (hand !== 'mag') continue;
      const body = stand(poses[pose]);
      const cell = carried(body, pulled[pack]);
      const label = id + ' ' + index + ' ' + pose;
      if (id === 'undertow') {
        assert(cell.R[1][1] > 0, label + ' inverted cap');
        if (pack === 'slide' || pack === 'in') assert.deepEqual(cell.R, body.R, label + ' turned in socket');
      }
      const h = eyed(grip, cell);
      const row = handRow(h.pose, h.at, null, 0, { hold: HOLD, f: F, unit: HAND, keep: 1, sag: 0.85, low: 1 });
      const joint = (i) => {
        const [x, y, z] = row.slice((FRAME + i) * 4, (FRAME + i) * 4 + 3);
        const depth = Math.max(0.1, h.at[2] * (1 - z / F));
        return [(x - CX) * depth, (y - CY) * depth, z * h.at[2]];
      };
      const forearm = V.unit(V.sub(joint(0), joint(4)));
      const palm = row.slice((FRAME + 1) * 4, (FRAME + 1) * 4 + 3);
      assert(V.dot(forearm, palm) > Math.cos(Math.PI / 3), label + ' folds the wrist over 60 degrees');
    }
  }
}
console.log(
  'Undertow: both frame reservoirs, pistol sight and barrel alignment, eight cues and held exchange at 15 Hz. Jovian grips on all 14 reservoirs',
);
