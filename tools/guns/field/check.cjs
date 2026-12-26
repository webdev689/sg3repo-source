// Runs inside the verified R5 renderer, after the same hooks as the bank encoder.
{
  const assert = require('node:assert/strict');
  const samples = process.argv.includes('--samples') ? {} : undefined;
  const report = { guns: 0, loadouts: 0, poses: 0, silencerProfiles: 0, actorKeys: 0, nativeKeys: 0, samples };
  const thermal = ['Claret', 'Sanguine', 'Rouge', 'Insurgent', 'Carmine'];
  const pistols = ['Carmine', 'Marshal', 'Equinox'];
  const names = [
    ...thermal,
    'Sentry',
    'Barrage',
    'Longwatch',
    'Breacher',
    'Marshal',
    'Furrow',
    'Thresher',
    'Solstice',
    'Sickle',
    'Equinox',
  ];
  assert.deepEqual(Object.keys(FIELD).sort(), names.slice().sort(), 'Incomplete field roster');

  function check(fx, label) {
    const cell = gunCell({ hand: 2, ...fx });
    const { spine, arms, cloth } = cell.outfit;
    const joints = [...spine, ...arms];
    assert(joints.length === 30 && joints.every(Number.isFinite), label + ' invalid joints');
    assert(cloth.length === 96 * 80 && cloth.some(Boolean), label + ' missing cloth');
    assert.equal(cell.frame.length, 96 * 80, label + ' frame dimensions');
    const [x, y] = cell.anchor[0];
    assert(
      Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < 96 && y >= 0 && y < 80,
      label + ' muzzle ' + [x, y],
    );
    if (FIELD[fx.weapon]) assert(fitted && fitted.gun === FIELD[fx.weapon], label + ' disconnected model');
    else assert(!fitted, label + ' replaced an unrelated actor');
    return cell;
  }

  const poses = {
    ready: {},
    walk: { walk: true, gait: 320 },
    aim: { aim: 1 },
    reload: { reload: 0.52 },
    sprint: { sprint: 3 },
    shot: { aim: 1, shot: 30 },
  };
  const capture = { ready: 2, aim: 1, reload: 2, shot: 2 };
  for (const weapon of names) {
    const { rows, layers } = FIELD[weapon];
    for (const [key, points] of Object.entries(layers)) {
      assert(
        points.length && points.length % 4 === 0 && points.every(Number.isFinite),
        weapon + '/' + key + ' surface',
      );
    }
    const pistol = pistols.includes(weapon);
    const sights = pistol ? 1 : ['Solstice', 'Rouge'].includes(weapon) ? 4 : 3;
    const mags = thermal.includes(weapon) ? 1 : pistol ? 2 : 3;
    const grips = pistol ? 1 : 3;
    assert.equal(Object.keys(rows).length, sights * 3 * grips * mags, weapon + ' loadout count');
    report.guns++;

    // Derive legal fits independently of the bake. Keep the R5 pose and
    // native sight fixed so a cached pose cannot masquerade as a fitted gun.
    // Observe each surface read even if the actor occludes it in profile.
    const used = new Set();
    FIELD[weapon].layers = new Proxy(layers, {
      get(parts, key) {
        used.add(key);
        return parts[key];
      },
    });
    let basic;
    for (let sight = 0; sight < sights; sight++)
      for (let barrel = 0; barrel < 3; barrel++)
        for (let grip = 0; grip < grips; grip++)
          for (let mag = 0; mag < mags; mag++) {
            const row = [sight, barrel, grip, mag].join('-');
            const label = weapon + '/' + row;
            assert(rows[row]?.length && rows[row].every((key) => Object.hasOwn(layers, key)), label + ' missing layer');
            used.clear();
            const cell = check({ weapon, dir: 2, sight: 0, fit: { sight, barrel, grip, mag } }, label);
            assert.deepEqual(fitted.keys, rows[row], label + ' wrong layer selection');
            assert.deepEqual(used, new Set(rows[row]), label + ' skipped or extra layer');
            if (row === '0-0-0-0') basic = cell.frame.slice();
            if (row === '0-1-0-0')
              assert(
                cell.frame.some((pixel, i) => pixel !== basic[i]),
                label + ' stale barrel',
              );
            report.loadouts++;
          }
    FIELD[weapon].layers = layers;

    // R5's Rouge has the 2x in slot 1 and the long scope in slot 2.
    // The workbench Longwatch carries its long scope on the stock receiver.
    const options = { Rouge: [0, 2, 3], Longwatch: [0, 1, 2, 0], Solstice: [0, 1, 2, 3], Marshal: [0, 0] };
    const mapping = options[weapon] ?? (pistol ? [0] : [0, 1, 2]);
    for (const [option, sight] of mapping.entries()) {
      const label = weapon + '/' + option;
      const mag = weapon === 'Marshal' ? option : 0;
      const fx = weapon === 'Marshal' ? { sight: 0, capacity: mag ? 9 : 6 } : { sight: option };
      check({ weapon, dir: 2, ...fx }, label);
      assert.deepEqual(fitted.keys, rows[[sight, 0, 0, mag].join('-')], label + ' native mapping');
      report.actorKeys++;
    }

    if (samples) samples[weapon] = {};
    const sight = { Solstice: 3, Rouge: 2, Longwatch: 3 }[weapon] ?? 0;
    for (let dir = 0; dir < 8; dir++) {
      for (const [pose, state] of Object.entries(poses)) {
        const label = [weapon, dir, pose].join('/');
        const cell = check({ weapon, dir, sight, ...state }, label);
        // At full extension Rouge's silencer used to leave the cell on both sides.
        if (pose === 'aim' && (dir === 2 || dir === 6)) {
          const fit = { sight: mapping[sight], barrel: 1, grip: 0, mag: 0 };
          const silenced = check({ weapon, dir, sight, ...state, fit }, label + '/silencer');
          const [x, y] = silenced.anchor[0];
          const sign = dir === 2 ? 1 : -1;
          assert(sign * (x - cell.anchor[0][0]) > 0, label + ' silencer left the socket at the bare muzzle');
          assert(silenced.frame[y * 96 + x], label + ' missing silencer tip');
          assert(!silenced.frame.some((pixel, i) => pixel && sign * ((i % 96) - x) > 1), label + ' misaligned tip');
          report.silencerProfiles++;
        }
        if (pose === 'shot' && dir === 2)
          assert(cell.after.some(Boolean) || cell.before.some(Boolean), label + ' flash');
        if (samples && dir === capture[pose]) {
          const rgba = Buffer.from(flat(cell).buffer).toString('base64');
          samples[weapon][pose] = { rgba, anchor: cell.anchor[0], dir };
        }
        report.poses++;
      }
    }
  }
  // A native key immediately after a coded weapon must release the fitting.
  for (const weapon of ['Horizon', 'Firmament', 'Oracle', 'Warden', 'Undertow']) {
    const count = weapon === 'Oracle' ? 4 : weapon === 'Undertow' ? 1 : 3;
    for (let sight = 0; sight < count; sight++) {
      check({ weapon, dir: 2, sight }, weapon + '/' + sight);
      report.nativeKeys++;
    }
  }

  // The R5 bank exposes one Equinox key. A custom chunk may still fit either rotor.
  report.reloads = 0;
  for (const weapon of ['Furrow', 'Thresher', 'Solstice', 'Sickle', 'Equinox']) {
    const gun = FIELD[weapon];
    const keys = gun.pistol ? ['0-0-0-0', '0-0-0-1'] : ['0-0-0-0', '2-0-1-1'];
    for (const key of keys) {
      const [sight, barrel, grip, mag] = key.split('-').map(Number);
      let start = 0;
      for (const pose of gun.reload) {
        assert(pose.until > start, weapon + ' non-increasing reload exposure');
        const reload = (pose.until + start) / 2000;
        start = pose.until;
        for (const dir of [2, 6]) {
          const label = [weapon, key, reload, dir].join('/');
          const fit = { sight, barrel, grip, mag };
          const cell = check({ weapon, dir, fit, reload }, label);
          assert.deepEqual(fitted.keys, gun.rows[key], label + ' wrong assembly');
          assert(!pose.held, label + ' detached charge cell');
          assert(cell.frame.some(Boolean), label + ' missing recharge');
          report.reloads++;
        }
      }
      assert.equal(start, 1000, weapon + ' complete recharge');
    }
  }
  // Exercise each complete loadout with the original R5 arm solver and
  // all eight directions. A muzzle part changes the socket and the pulse.
  report.saturnianViews = 0;
  for (const weapon of ['Furrow', 'Thresher', 'Solstice', 'Sickle', 'Equinox']) {
    const gun = FIELD[weapon];
    for (const row of Object.keys(gun.rows)) {
      const [sight, barrel, grip, mag] = row.split('-').map(Number);
      const fit = { sight, barrel, grip, mag };
      for (let dir = 0; dir < 8; dir++) {
        const label = [weapon, row, dir].join('/');
        const data = { weapon, fit, sight, dir };
        const cell = check({ ...data, aim: 1, shot: 30 }, label);
        assert.deepEqual(fitted.keys, gun.rows[row], label + ' fired the wrong weapon');
        if (!gun.pistol) assert(fitted.back > 0 && fitted.back < 0.05, label + ' shoulder fit');
        const [x, y] = cell.anchor[0];
        if (dir === 2 || dir === 6) {
          const pulse = cell.before.some(Boolean) || cell.after.some(Boolean);
          assert.equal(pulse, barrel !== 1, label + ' firing effect');
          let attached = false;
          for (let j = y - 1; j <= y + 1; j++)
            for (let i = x - 1; i <= x + 1; i++) if (cell.frame[j * 96 + i]) attached = true;
          assert(attached, label + ' detached emitter');
        }
        report.saturnianViews++;
      }
    }
    if (!gun.pistol) {
      const data = { weapon, dir: 2, aim: 1, sight: 0 };
      const grip = check({ ...data, fit: { sight: 0, barrel: 0, grip: 1, mag: 0 } }, weapon + ' vertical');
      const plain = check(data, weapon + ' guard');
      assert.notDeepEqual(grip.outfit.arms, plain.outfit.arms, weapon + ' support hand did not move to the grip');
    }
  }
  assert.equal(report.saturnianViews, 357 * 8);
  for (const grip of [0, 1, 2]) {
    const relative = (reload) => {
      const fit = { sight: 0, barrel: 0, grip, mag: 0 };
      const { anchor } = check({ weapon: 'Sickle', dir: 2, fit, reload }, 'Sickle pump');
      return anchor[0][0] - anchor[2][0];
    };
    const seat = relative(0.13),
      drawn = relative(0.46),
      home = relative(0.9);
    assert(drawn > seat + 1 && drawn > home + 1, 'Sickle support hand must ride the slide');
  }
  // On the actor's left, the rotor is visible as it turns out of the yoke.
  const opening = { weapon: 'Equinox', dir: 6, sight: 0, reload: 0.46 };
  const rotors = [6, 9].map((capacity, mag) => {
    const label = mag ? 'quickdraw' : 'standard';
    const cell = check({ ...opening, capacity }, 'Equinox/' + label);
    assert.deepEqual(fitted.keys, FIELD.Equinox.rows['0-0-0-' + mag]);
    const rgba = Buffer.from(flat(cell).buffer).toString('base64');
    if (samples) samples.Equinox[label] = { rgba, anchor: cell.anchor[0], dir: opening.dir };
    return rgba;
  });
  assert.notEqual(rotors[0], rotors[1], 'Equinox rotor did not change in the R5 render');
  assert.equal(report.reloads, 528);
  assert.equal(report.loadouts, 807);
  assert.equal(report.poses, 15 * 8 * 6);
  assert.equal(report.silencerProfiles, 30);
  assert.equal(report.actorKeys + report.nativeKeys, 56);
  process.stdout.write(JSON.stringify(report) + '\n');
}
