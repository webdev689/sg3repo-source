// The workbench and soldier sprite must hold every Jovian exposure, including
// the last few falling droplets. Exercise the real pixel callbacks without a browser.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = (id) => fs.readFileSync(__dirname + '/../page/src/' + id + '.js', 'utf8');
const { shoot, carmineProfile, kickFor, rangeKick, stand, jolt, F, CY, pressureTime, ARMORY } = new Function(
  'globalThis',
  'ImageData',
  ['catalog', 'view', '../../kit/poses', 'live', 'photonic', 'hydraulic', 'discharge', 'saturnian', 'shot']
    .map(read)
    .join('\n;') +
    '\nreturn {shoot:globalThis.shoot,carmineProfile,kickFor,rangeKick,stand,jolt,F,CY,pressureTime,ARMORY};',
)(
  {},
  class {
    constructor(w, h) {
      this.data = new Uint8ClampedArray(4 * w * h);
    }
  },
);
const shot = (ms) => [{ seed: 4, age: ms / 1000 }];
const amber = ([r, g, b]) => r > b && r > g;
const blue = ([r, g, b]) => r === 74 && g === 168 && b === 255;

// Measure the actual reticle pixels so the test follows changes to the optic.
const reticle = [];
require('../kit/jovian-sights.js').optic.aim.ink(
  {
    W: 192,
    H: 108,
    K: [],
    put(x, y, k) {
      if (k === 7) reticle.push([x, y]);
    },
  },
  { LENS: 5, HOT: 7 },
);
assert(reticle.length);
const parallax = [];
require('../guns/oracle/fittings.js').scope.aim.ink(
  {
    W: 192,
    H: 108,
    put(x, y, k) {
      // Exclude glass, housing and the projected muzzle in the lower gap.
      if (k === 5 || Math.hypot(x - 95.5, y - 53.5) > 37.5 || (y >= 76 && Math.abs(x - 95.5) < 7)) return;
      parallax.push([x, y]);
    },
  },
  { LENS: 5, HOT: 7, TRIM: 3, STEEL: 2, POLY: 1 },
);
assert(parallax.length);

function check(id, variant) {
  const { tips, pistol, ready: pose } = require('../guns/' + id + '/gun.js');
  const clock = pistol ? carmineProfile(stand(pose), tips.Basic, id) : kickFor(variant, id);
  const mode = {
    aggressive: variant === 3,
    concussion: variant === 7,
    tempered: variant === 5,
    quickdraw: variant === 9,
  };
  const hot = id === 'oracle' || pistol ? blue : amber;
  const firedAt = 60 / ARMORY.types[variant].rpm;
  const sprite = (ms, options = {}) => {
    const pixels = new Map();
    shoot[id + 'Pixels'](shot(ms), { x: 0, y: 0, ...mode, ...options }, (x, y, r, g, b, a) => {
      assert(Number.isInteger(x) && Number.isInteger(y));
      const key = x + ',' + y;
      assert(!pixels.has(key), 'one exposure per native pixel');
      pixels.set(key, [r, g, b, a]);
    });
    return pixels;
  };
  const ready = (ms, options = {}) =>
    shoot(shot(ms), {
      id,
      ...mode,
      at: stand(pose),
      tip: tips.Basic,
      fire: 'star',
      kick: jolt(ms, 1, clock).kick,
      ...options,
    }).data.slice();
  let start = 0,
    previous;
  const hotUntil = id === 'horizon' ? 52 : 40;
  for (const [i, hold] of clock.ms.entries()) {
    const last = start + hold - 0.001;
    const frame = sprite(start);
    const age = firedAt + start / 1000 - firedAt;
    assert.deepEqual(jolt(pressureTime(age), 1, clock), jolt(start, 1, clock), 'recoil missed shot boundary');
    assert.deepEqual(sprite(age * 1000), frame, 'spray missed shot boundary');
    assert(frame.size, 'missing exposure at ' + start);
    assert.notDeepEqual(frame, previous, 'repeated exposure at ' + start);
    assert.deepEqual(sprite(last), frame, 'sprite moved within held frame at ' + start);
    assert.deepEqual(ready(last), ready(start), 'first-person motion within held frame at ' + start);
    assert.equal([...frame.values()].some(hot), start < hotUntil);
    assert(![...sprite(start, { barrel: 1 }).values()].some(hot), 'hot silencer');
    // SG3 takes a scalar ADS height, or a full displacement from the socket.
    // A bare pair as a height would turn every aimed position into NaN.
    for (const grip of pistol ? [1] : [1, 0.75]) {
      const range = rangeKick(clock, grip);
      const aim = range.socket
        ? range.socket(range, i, pistol ? [96, 72] : [96, 60], true)
        : [0, Math.round(range.aim[i] * grip)];
      const hip = range.socket
        ? range.socket(range, i, pistol ? clock.tip : [110, 66])
        : range.ready[i].map((n) => Math.round(n * grip) || 0);
      assert.deepEqual(aim, jolt(start, grip, clock).drop);
      assert.deepEqual(hip, jolt(start, grip, clock).kick);
    }
    previous = frame;
    start += hold;
  }
  assert.equal(start, pistol ? 380 : 320);
  assert.equal(sprite(start).size, 0);
  assert.equal(sprite(0, { calm: true }).size, 0);
  assert(!ready(0, { calm: true }).some(Boolean));
  assert(!ready(0, { loose: true }).some(Boolean));
  if (hot === amber)
    assert(
      [...sprite(0).values()].some(([r, g, b]) => r === 255 && g === 181 && b === 78),
      'missing amber core',
    );
  assert.notDeepEqual(sprite(0), sprite(0, { barrel: 2 }));
  assert.notDeepEqual(sprite(0), sprite(0, { dx: 0, dy: 0 }));
  if (pistol) {
    assert.notDeepEqual(ready(0), ready(0, { quickdraw: !mode.quickdraw }), 'identical first-person handgun shots');
    assert(start < 1000 * firedAt, 'handgun recoil carried into the next shot');
    const carmine = require('../guns/carmine/gun.js');
    const other = carmineProfile(stand(carmine.ready), carmine.tips.Basic);
    assert.deepEqual(clock.aim, other.aim, 'shared ADS movement changed');
    assert.notDeepEqual(clock.degrees, other.degrees, 'Undertow lost its own ready stroke');
  }
  if (id === 'warden') {
    assert.notDeepEqual(ready(0), ready(0, { concussion: !mode.concussion }), 'identical first-person shells');
    assert(start < 1000 * firedAt, 'recoil carried into the next shell');
  }
  if (id === 'oracle') {
    assert.notDeepEqual(ready(0), ready(0, { tempered: !mode.tempered }), 'identical first-person sniper shots');
    assert(start < 1000 * firedAt, 'recoil carried into the next shot');
  }
  assert(
    [...sprite(76).values()].some(([r, g, b]) => b > g && g > r),
    'missing cool spray',
  );
  assert(
    [...sprite(272).keys()].every((key) => Number(key.split(',')[1]) > 0),
    'beads should have fallen below the bore',
  );
  for (const [tip, fire] of [
    [tips.Basic, 'star'],
    [tips['Muzzle brake'], 'sides'],
  ]) {
    const sights = pistol ? [] : [[74, reticle]];
    if (id === 'oracle') sights.push([76, parallax]);
    for (const [sill, marks] of sights) {
      const at = { R: stand().R, T: [0, ((CY - sill) * (tip + 0.25)) / F, 0.25] };
      for (let ms = 0; ms < start; ms += 12) {
        const kick = jolt(ms, 1, clock).drop;
        const d = ready(ms, { tip, fire, at, kick, aimed: 1.25, marked: true, parallax: marks === parallax });
        const index = (x, y) => 4 * (x + kick[0] + shoot.SIDE + (y + kick[1]) * (192 + shoot.SIDE * 2));
        for (const [x, y] of marks) assert.equal(d[index(x, y) + 3], 0, 'spray over reticle at ' + ms);
        if (marks === parallax && ms < hotUntil) {
          const i = index(96, sill);
          assert(d[i + 3] === 255 && d[i + 2] >= 200, 'flash missed the barrel inside Parallax');
        }
      }
    }
    // Check the base of the jet and each pair of ports with the fitted muzzle.
    const data = ready(0, { tip, fire, kick: [0, 0] }),
      { T } = stand(pose);
    if (pistol) {
      // The hologram moves with the wrist and the barrel travels with
      // both hands. Check the transformed ring and all four brake ports.
      const at = { R: stand().R, T: [0, ((CY - 72) * (tip + 0.25)) / F, 0.25] };
      const project = (z, x = 0) => [96 + (F * (T[0] + x)) / (T[2] + z), CY - (F * T[1]) / (T[2] + z)];
      const recoil = carmineProfile(stand(pose), tip, id, tips.Basic);
      const muzzle = recoil.tip;
      const alpha = (image, x, y) =>
        image[4 * (Math.floor(x) + shoot.SIDE + Math.floor(y) * (192 + 2 * shoot.SIDE)) + 3];
      let ms = 0;
      for (const [cel, hold] of recoil.ms.entries()) {
        const kick = recoil.socket(recoil, cel, [96, 72], true);
        const ads = ready(ms, { at, tip, fire, kick, aimed: 1.4 });
        for (let y = -5; y <= 5; y++)
          for (let x = -5; x <= 5; x++) {
            if (Math.hypot(x, y) > 5.1) continue;
            const [u, v] = recoil.project(recoil, cel, [96 + x, 62 + y], true);
            assert.equal(alpha(ads, Math.round(u), Math.round(v)), 0, 'spray covered moving handgun ring');
          }
        if (ms < hotUntil) {
          const hip = ready(ms, { tip, fire, kick: recoil.socket(recoil, cel, muzzle) });
          const checkPoint = (z, x = 0) => {
            const [u, v] = recoil.project(recoil, cel, project(z, x));
            assert.equal(alpha(hip, u, v), 255, 'flash left the handgun fitting');
          };
          checkPoint(tip);
          if (fire === 'sides')
            for (const gap of [0.078, 0.174]) for (const x of [-0.032, 0.032]) checkPoint(tip - gap, x);
        }
        ms += hold;
      }
      continue;
    }
    const socket = (z, x = 0) => {
      const u = Math.floor(96 + shoot.SIDE + (F * (T[0] + x)) / (T[2] + z));
      const v = Math.floor(CY - (F * T[1]) / (T[2] + z));
      const i = 4 * (u + v * (192 + shoot.SIDE * 2));
      assert(data[i + 3] === 255 && data[i + (id === 'oracle' ? 2 : 0)] >= 200, 'detached flash');
    };
    socket(tip);
    if (fire === 'sides') for (const gap of [0.078, 0.174]) for (const x of [-0.032, 0.032]) socket(tip - gap, x);
  }
  console.log(
    id,
    variant,
    clock.ms.length,
    'holds, matched recoil, cool silencer, ports, falling spray and clear sight',
  );
  return sprite(0);
}

const horizon = check('horizon', 0);
const impact = check('firmament', 2);
const rapid = check('firmament', 3);
const powered = check('oracle', 4);
const tempered = check('oracle', 5);
const slug = check('warden', 6);
const scatter = check('warden', 7);
const high = check('undertow', 8);
const quick = check('undertow', 9);
assert.notDeepEqual(high, quick);
assert.notDeepEqual(impact, horizon);
assert.notDeepEqual(rapid, impact);
assert.notDeepEqual(powered, tempered);
assert.notDeepEqual(kickFor(4, 'oracle').ready, kickFor(5, 'oracle').ready);
assert.notDeepEqual(slug, impact);
const spread = (pixels) =>
  Math.max(
    ...[...pixels].filter(([, color]) => amber(color)).map(([key]) => Math.abs(Number(key.split(',')[1]) + 0.5)),
  );
assert(spread(scatter) > spread(slug), 'pellet trails should fan out farther than the slug');
assert.notDeepEqual(kickFor(6, 'warden').ready, kickFor(7, 'warden').ready);
