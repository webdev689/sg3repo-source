// Use the actual workbench clock without requiring a browser or the optional range pack.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stand, seen, CY } = require('../kit/view.js');
const gun = require('../guns/oracle/gun.js');
const horizon = require('../guns/horizon/gun.js');
assert.equal(gun.variant, 4);
for (const [key, part] of Object.entries(horizon.fittings))
  assert.equal(gun.fittings[key], part, key + ' must be shared');
assert.equal(gun.fittings.scope.seat, 'rail');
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
const { reel, ventCel } = armoryRig({
  $: () => ({}),
  fit,
  foundry: () => 'Jovian',
  heavy: no,
  rifle: no,
  shotgun: no,
  gun: () => ({ name: gun.name, moving: gun.moves }),
  stats: () => ARMORY.types[(gun.variant & ~1) + fit.frame],
});

// The handoff, empty socket, fresh pack, strike and return correspond to the five sound cues.
const cues = { 2: 152, 5: 339, 6: 421, 9: 661, 13: 924 };
for (const [frame, ms] of [1500, 2000].entries()) {
  fit.frame = frame;
  for (fit.mag = 0; fit.mag < 3; fit.mag++) {
    const duration = ms * (fit.mag === 2 ? 0.75 : 1);
    const cells = reel();
    let t = 0;
    for (const [i, cell] of cells.entries()) {
      if (cues[i]) assert(Math.abs(t - (duration * cues[i]) / 1000) < 1, cell[0] + ' out of sync');
      t += cell[3];
    }
    assert(Math.abs(t - duration) < 1e-6, 'incorrect reload duration');
    const visible = new Set();
    for (let tick = 0; tick < (duration * 15) / 1000; tick++) {
      const age = (tick * 1000) / 15;
      const i = ventCel(cells, age);
      assert.equal(i, ventCel(cells, age + 60), 'changed between ticks');
      visible.add(i);
    }
    assert.deepEqual(
      [...visible],
      cells.map((_, i) => i),
      'dropped a pose',
    );
  }
}

// During a swap the gun answers the hand in a few whole stands, each held: it is never seen to drift.
for (const [id, start, end] of [
  ['horizon', 'latch', 'load'],
  ['firmament', 'latch', 'lock'],
  ['warden', 'pop', 'dock'],
  ['oracle', 'set', 'met'],
  ['undertow', 'open', 'open'],
]) {
  const { poses, reload } = require('../guns/' + id + '/gun.js').moves;
  const from = reload.findIndex(([pose]) => pose === start);
  const to = reload.findLastIndex(([pose]) => pose === end);
  assert(to - from >= 6, id + ' missing exchange');
  const stands = reload.slice(from, to + 1).map(([name]) => JSON.stringify(stand(poses[name])));
  assert(new Set(stands).size <= 5, id + ' drifts through the exchange');
  const first = stand(poses[start]);
  for (const s of stands) {
    const { T } = JSON.parse(s);
    assert(Math.hypot(...T.map((v, i) => v - first.T[i])) < 0.045, id + ' wanders in the exchange');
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
console.log('Oracle reload: six timings, clear muzzle, shared fittings and held Jovian receivers');
