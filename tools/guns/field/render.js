// Executed in the verified R5 gunThird closure, just before its light pass.
// Actor keys are the mission sight slots. Tool previews can specify a complete fit.
let fitted;
function fieldPose(fx) {
  const name = fx.weapon ?? 'Claret',
    gun = FIELD[name];
  fitted = null;
  if (!gun) return;
  const slot = fx.sight ?? (name === 'Rouge' ? 2 : 0);
  const sight = name === 'Rouge' ? [0, 2, 3][slot] : name === 'Longwatch' && slot === 3 ? 0 : slot;
  const fit = fx.fit ?? {
    sight,
    barrel: 0,
    grip: 0,
    mag: ['Equinox', 'Marshal'].includes(name) && fx.capacity === 9 ? 1 : 0,
  };
  const key = gun.fit ?? [fit.sight, fit.barrel, fit.grip, fit.mag].join('-');
  const keys = gun.rows[key];
  if (!keys) throw Error('Missing field assembly ' + name + '/' + key);
  const pose = fx.reload >= 0 && fx.reload < 1 ? gun.reload?.find((row) => row.until > 1000 * fx.reload) : null;
  fitted = { gun, keys, fx, pose };
}

// Run before the R5 elbow solver, so the forearm, glove and recorded socket
// all follow the same grip. Keep the original arm and shoulder animation.
function fieldSupport(pos, spec, mesh, grasp) {
  if (!fitted) return pos(grasp, spec.support, spec.depth + 0.38);
  const { gun, keys, pose } = fitted;
  const stop = spec.pad || mesh.rear.reduce((n, p) => Math.max(n, -p[0]), 0);
  fitted.back = stop / gun.shoulder;
  const scale = ((spec.tip - spec.origin[0] + 0.65) * spec.scale) / (gun.tip - gun.hand);
  const [lo, hi] = gun.guard;
  let along = Math.min(hi, Math.max(lo, grasp / scale));
  let down = spec.support;
  if (keys.includes('long')) {
    along = gun.grip[0] - gun.hand;
    down = gun.grip[1] * 0.037;
  }
  // Sickle's hand and grip ride the pump on the way out and back in.
  if (gun.pump && pose) along -= pose.angle * 1000;
  return pos(along * scale, down, spec.depth + 0.38);
}

// R5 places the corona at front, but its individual rays used an unfitted
// nose. Translate the ray basis by precisely the same amount as the socket.
function fieldFlare(world, front, nose, face) {
  if (!fitted?.gun.saturnian) return world;
  const base = world(nose, face);
  return (a, b, c) => world(a, b, c).map((v, i) => v + front[i] - base[i]);
}

function drawField(world, fieldDot, front, palm) {
  const { gun, keys, pose } = fitted;
  // One basis per pose. Match the R5 grip and the original muzzle exactly,
  // including the local depth term used by the hands and the jacket.
  const o = world(0);
  const axis = (a, b, c) => world(a, b, c).map((v, i) => v - o[i]);
  const down = axis(0, 1, 0),
    left = axis(0, 0, 1),
    along = axis(1, 0, 0);
  const forward = front.map((v, i) => (v - o[i]) / (gun.tip - gun.hand));
  const girth = gun.pistol ? 0.049 : gun.thermal ? 0.042 : 0.037;
  const back = fitted.back ?? gun.back ?? girth;
  // The long suppressor can run off either edge on the longest sniper.
  // Shorten only the overhang, keeping the rail, hands and shoulder fixed.
  const tip = gun.ends[keys.find((key) => key in gun.ends)] ?? gun.tip;
  const extension = Math.max(0, tip - gun.tip);
  let stretch = 1;
  for (const [i, limit] of [
    [0, 94],
    [1, 78],
  ]) {
    const delta = forward[i] * extension;
    if (delta > 0) stretch = Math.min(stretch, (limit - front[i]) / delta);
    if (delta < 0) stretch = Math.min(stretch, (1 - front[i]) / delta);
  }
  stretch = Math.max(0, stretch);
  for (const key of keys) {
    const mag = key === keys.at(-1);
    if (mag && pose && !pose.cell) continue;
    const muzzle = key === 'silencer' || key === 'brake';
    const swing = pose?.fore && (muzzle || key === 'laser');
    const transform = mag ? pose?.cell : swing ? pose.fore : null;
    const receiver = key === keys[0];
    const layer = gun.layers[receiver && pose?.angle ? key + '-' + pose.angle : key];
    // While the support hand is carrying a detached magazine, use the R5
    // wrist instead of the first-person path through camera space.
    const center = mag && pose?.held && palm ? gun.centers[key] : null;
    for (let i = 0; i < layer.length; i += 4) {
      let a = layer[i],
        b = layer[i + 1],
        c = layer[i + 2];
      if (key === 'long' && gun.pump && pose) a -= pose.angle * 1000;
      if (muzzle && a > gun.tip) a = gun.tip + (a - gun.tip) * stretch;
      if (center) {
        a -= center[0];
        b -= center[1];
        c -= center[2];
      }
      if (transform) {
        const { R } = transform;
        const T = center ? [0, 0, 0] : transform.T;
        const x = -c,
          y = -b,
          z = a;
        a = R[2][0] * x + R[2][1] * y + R[2][2] * z + 1000 * T[2];
        b = -R[1][0] * x - R[1][1] * y - R[1][2] * z - 1000 * T[1];
        c = -R[0][0] * x - R[0][1] * y - R[0][2] * z - 1000 * T[0];
      }
      if (center) {
        fieldDot(
          ...palm.map((v, j) => v + a * girth * along[j] + (b * girth - 0.65) * down[j] + (c * girth - 1) * left[j]),
          layer[i + 3] >>> 0,
        );
        continue;
      }
      a -= gun.hand;
      b *= girth;
      c *= girth;
      const f = a < 0 ? along : forward;
      if (a < 0) a *= back;
      fieldDot(
        o[0] + a * f[0] + b * down[0] + c * left[0],
        o[1] + a * f[1] + b * down[1] + c * left[1],
        o[2] + a * f[2] + b * down[2] + c * left[2],
        layer[i + 3] >>> 0,
      );
    }
  }
  // The same point drives both the encoded socket and R5's light layers.
  if (tip !== gun.tip) for (let i = 0; i < 3; i++) front[i] += forward[i] * extension * stretch;
  return front;
}
