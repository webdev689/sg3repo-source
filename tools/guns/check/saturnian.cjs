// Run the real range and cue bank independently of the browser and the baked gun pictures.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { missionFrom } = require('../../../client/src/rules/mission.ts');
const { FOUNDRY_MODELS } = require('../../../shared/armory.ts');
const { KIT } = require('../page/src/kit.js');
const { stand } = require('../kit/view.js');
const { carried } = require('../kit/poses.js');

const read = (name) => readFileSync(__dirname + '/../page/' + name);
const { types, founders } = runInNewContext(read('src/catalog.js') + '\nARMORY');
assert.deepEqual([...founders.Saturnian.arms], FOUNDRY_MODELS.Saturnian);
const wasm = new WebAssembly.Module(read('range/mission.wasm'));
const sheet = read('range/art/cues.bin');
const pcm = 4 + sheet.readUInt32LE(0);
const { events, takes } = JSON.parse(sheet.toString('utf8', 4, pcm));

// A light cell removes a quarter of the time, so a short gesture can
// disappear. The first visible hold must be within one tick of its sound.
function checkChargeFrames(weapon, moves, reload, charge) {
  for (const scale of weapon === 'Equinox' ? [1] : [1, 0.75]) {
    const ticks = Math.round(15 * reload * scale);
    const names = Array.from(
      { length: ticks },
      (_, i) => moves.reload[Math.round((i * (moves.reload.length - 1)) / (ticks - 1))][0],
    );
    for (const [i, name] of ['brace', 'draw', 'release', 'lock'].entries()) {
      const delta = (names.indexOf(name) * 1000) / 15 - charge[i][1] * scale;
      assert(Math.abs(delta) < 1000 / 15, weapon + ' ' + name + ' outside its sound cue in ' + ticks + ' frames');
    }
  }
}

function checkCues(weapon, variant, reload) {
  const suffix = weapon + (variant & 1);
  // The handgun shares the carbine's charge mechanism and has its own cycling sound.
  const source = weapon === 'Equinox' ? 'Furrow' : weapon;
  const fire = events['fire' + suffix];
  const charge = events['reload' + suffix];
  const stages = ['brace', 'charge', 'release', 'lock'];
  assert.deepEqual(
    fire.map(([key]) => key),
    weapon === 'Equinox' ? [weapon, weapon + '-cycle'] : [weapon],
  );
  assert.deepEqual(
    charge.map(([key]) => key),
    stages.map((stage) => 'Saturnian-' + source + '-' + stage),
  );
  assert.equal(fire[0][1], 0);
  if (weapon === 'Equinox') {
    const { pistol, moves } = require('../guns/equinox/gun.js');
    assert.equal(pistol, true);
    assert.equal(takes[weapon][1], 17040);
    assert.equal(takes[weapon + '-cycle'][1], 3840);
    assert.equal(fire[1][1], 142);
    // The left hand is on its hold or away. The cylinder stays on the moving axle, and stops a whole number of
    // thirds of a turn on, which both chamber counts share.
    let turn = 0;
    for (const [pose, cell, hand] of moves.reload) {
      assert(hand === 'own' || (hand === null && pose !== 'home'), pose);
      const { pull } = moves.poses[pose];
      const g = stand(moves.poses[pose]);
      const rotor = carried(g, moves.pulled[cell]);
      assert(
        rotor.T.every((v, i) => Math.abs(v - g.T[i] + pull * g.R[i][0]) < 1e-7),
        pose + ' off axle',
      );
      turn = Math.max(turn, moves.pulled[cell][4]);
    }
    assert(turn > 0 && turn % 120 === 0);
    checkChargeFrames(weapon, moves, reload, charge);
  }
  if (weapon === 'Furrow') {
    assert.equal(takes[weapon][1], 6000);
    const marks = variant === 0 ? [178, 270, 622, 1150] : [181, 273, 630, 1165];
    assert.deepEqual(
      charge.map(([, delay]) => Math.round(delay)),
      marks,
    );
  }
  if (weapon === 'Solstice') {
    assert.equal(takes[weapon][1], 11808);
    const moves = require('../guns/solstice/moves.js');
    const pin = [0, -0.04, 0.182];
    const anchor = ({ R, T }) => R.map((row, i) => T[i] + row.reduce((s, c, k) => s + c * pin[k], 0));
    // The contact point stays captive in the front bearing even on the
    // short cycle. The draw fraction also drives both induction collars.
    for (const [pose, cell, hand] of moves.reload) {
      const g = stand(moves.poses[pose]),
        pulled = moves.pulled[cell];
      const start = anchor(g),
        end = anchor(carried(g, pulled));
      assert(
        start.every((p, i) => Math.abs(p - end[i]) < 0.0001),
        pose + ' hinge moved',
      );
      const travel = moves.poses[pose].pull || 0;
      assert(Math.abs(travel * 480 - pulled[3]) < 1e-7, pose + ' detached collar');
      if (travel) assert.equal(hand, 'mag');
    }
    checkChargeFrames(weapon, moves, reload, charge);
  }
  if (weapon === 'Thresher') {
    assert.equal(takes[weapon][1], 7152);
    const moves = require('../guns/thresher/moves.js');
    // The feed and spool must travel together even on the shorter light drum cycle.
    for (const [pose, drum, hand] of moves.reload) {
      const pull = moves.poses[pose].pull || 0;
      const [drop, across, forward] = moves.pulled[drum];
      assert.equal(drop, pull, pose);
      assert.equal(across, 0, pose);
      assert(Math.abs(forward + 0.18 * pull) < 1e-8, pose);
      if (drop) assert.equal(hand, 'mag', pose);
    }
    checkChargeFrames(weapon, moves, reload, charge);
  }
  if (weapon === 'Sickle') {
    assert.equal(takes[weapon][1], 14304);
    const { pump, moves } = require('../guns/sickle/gun.js');
    // The support hand follows the fore-end while the cell stays seated.
    assert.equal(pump, true);
    assert.deepEqual(moves.pulled.in, [0, 0, 0, 0]);
    for (const [pose, cell, hand] of moves.reload) {
      assert.equal(cell, 'in', pose);
      assert.equal(hand, 'own', pose);
    }
    const { brace, draw, release, lock } = moves.poses;
    assert.equal(brace.pull, 0);
    assert(draw.pull > 0 && release.pull > draw.pull);
    assert.equal(lock.pull, 0);
    checkChargeFrames(weapon, moves, reload, charge);
  }
  for (const cues of [fire, charge]) {
    let previous = -1;
    for (const [key, delay, volume, pitch] of cues) {
      assert(delay > previous && delay < reload * 1000 && volume > 0 && pitch > 0, key);
      previous = delay;
      const [offset, length] = takes[key];
      const start = pcm + offset * 2;
      const end = start + length * 2;
      assert(start >= pcm && end <= sheet.length && sheet.subarray(start, end).some(Boolean), key);
    }
  }
}

function checkFit(weapon, frame, fit) {
  const { variant, grip, magazine } = fit;
  const mission = missionFrom(wasm);
  mission.make(null, { steady: false, assist: true, story: false, volume: 0.78, sens: 1, saver: false }, 4827);
  mission.tick({ acts: ['range'] });
  mission.tick({ acts: ['pause', { armory: fit }, 'pause'] });
  for (let tick = 0; tick < 30; tick++) mission.tick({});
  mission.events();

  const gun = mission.state().armory;
  assert.equal(gun.weapon, weapon);
  for (const [key, value] of Object.entries(fit)) assert.equal(gun[key] ?? 0, value, key);
  for (const key of ['rpm', 'damage', 'capacity']) assert.equal(gun[key], frame[key], key);
  assert.equal(gun.kick ?? 1, KIT.grip[grip].kick ?? 1);
  assert.equal(gun.range, frame.range * (grip === 2 ? 1.25 : 1));
  const extended = Math.ceil(frame.mag * (variant < 4 ? 4 / 3 : 1.5));
  assert.equal(gun.mag, magazine === 1 ? extended : frame.mag);
  assert.equal(gun.rounds, gun.mag);
  assert.equal(gun.reload, frame.reload * (magazine === 2 ? 0.75 : 1));
  assert.equal(gun.commit, gun.reload);
  assert.equal(gun.interval, 60 / frame.rpm / (frame.burst === 3 ? 2.25 : 1));

  // Hold until the second volley starts. An immediate reload must wait for all queued shots and the cooldown.
  const volley = (60 * frame.burst) / frame.rpm;
  const ticks = (seconds) => Math.ceil(Math.max(0, 60 * seconds - 1e-6));
  const expected = [];
  for (const time of [0, volley]) {
    for (let i = 0; i < frame.burst; i++) expected.push(ticks(time + i * gun.interval));
  }
  const suffix = weapon + (variant & 1);
  const shots = [];
  const reloads = [];
  const start = ticks(2 * volley);
  const finish = start + ticks(gun.reload);
  for (let t = 0; t <= finish + 1; t++) {
    mission.tick(t <= ticks(volley) ? { fire: true } : t === ticks(volley) + 1 ? { acts: ['reload'] } : {});
    for (const event of mission.events()) {
      if (event.kind !== 'fx' || !/^(fire|reload)/.test(event.name)) continue;
      const firing = event.name.startsWith('fire');
      assert.equal(event.name, (firing ? 'fire' : 'reload') + suffix);
      (firing ? shots : reloads).push(t);
      const state = mission.state();
      assert.equal(state.armory.rounds, gun.mag - shots.length);
      if (!firing) assert.equal(state.action, 'reload');
      // With this range seed the first two carbine hits land on the same target.
      if (firing && variant < 2 && shots.length <= 2) assert.equal(state.armory.resonance, shots.length);
    }
    if (t === finish - 1) assert.equal(mission.state().armory.rounds, gun.mag - expected.length);
  }
  assert.deepEqual(shots, expected);
  assert.deepEqual(reloads, [start]);
  // Accumulating 1/60 s can put an exact multiple one tick over its deadline.
  const final = mission.state();
  assert.equal(final.action, 'idle');
  assert.equal(final.armory.rounds, gun.mag);
  assert.equal(final.armory.reserve + gun.mag, frame.capacity - shots.length);
}

for (const [model, weapon] of FOUNDRY_MODELS.Saturnian.entries()) {
  let fits = 0;
  for (const variant of [model * 2, model * 2 + 1]) {
    const frame = types[variant];
    checkCues(weapon, variant, frame.reload);
    const pistol = frame.family === 'Handgun';
    const sights = frame.family === 'Sniper' ? 4 : 3;
    for (let sight = 0; sight < sights; sight++) {
      for (let grip = 0; grip < (pistol ? 1 : KIT.grip.length); grip++) {
        for (let magazine = 0; magazine < (pistol ? 1 : KIT.mag.length); magazine++) {
          const fit = { foundry: 'Saturnian', variant, sight, grip, magazine };
          try {
            checkFit(weapon, frame, fit);
          } catch (error) {
            throw new Error(weapon + ' ' + JSON.stringify(fit), { cause: error });
          }
          fits++;
        }
      }
    }
  }
  console.log(weapon, fits, 'range fits passed with firing, charge timing and audio cues');
}
