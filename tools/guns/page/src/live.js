// Each recoil step holds a ready offset, an aimed offset and a muzzle light level.
const JOLT = {
  ms: [20, 20, 20, 20, 30, 30, 40, 40, 40, 60],
  ready: [
    [0, -1],
    [2, -3],
    [2, -2],
    [1, -2],
    [1, -1],
    [0, -1],
    [0, 0],
    [0, 1],
  ],
  aim: [1, 3, 3, 2, 1, 1],
};
// The ten native firing holds follow the Rouge R5 clock. In ADS the
// reticle, rim, body and reflected flare all follow a single displacement.
const ROUGE_KICK = {
  ms: [20, 20, 20, 30, 30, 40, 60, 80, 100, 120],
  ready: [
    [0, -1],
    [1, -3],
    [2, -6],
    [2, -6],
    [2, -6],
    [2, -5],
    [1, -2],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  aim: [1, 3, 5, 5, 5, 4, 2, 0, 0, 0],
};
// Insurgent's native exposure clock. Use a single step for both optics
// and the receiver so the sight never slides over a stationary weapon.
const INSURGENT_KICK = {
  ms: [20, 20, 20, 20, 20, 20, 20, 20, 40, 40, 40, 40, 40, 40, 40, 40, 60, 80],
  ready: [
    [0, -1],
    [1, -3],
    [2, -5],
    [2, -6],
    [2, -6],
    [2, -6],
    [2, -6],
    [2, -5],
    [2, -3],
    [2, -2],
    [1, -1],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  aim: [1, 1, 2, 2, 3, 3, 3, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0],
};
// SG3 handgunKick.ts and firearms.ts. These are R5's registration marks,
// expressed in the 192-wide source. Measure each fitted muzzle independently.
// Each of the twelve impulses holds its drawing for the full native exposure.
const CARMINE_MS = [20, 20, 20, 20, 25, 25, 30, 30, 35, 40, 50, 65];
const CARMINE_IMPULSE = [0.15, 0.66, 1, 0.95, 0.79, 0.56, 0.33, 0.13, -0.045, -0.061, -0.012, 0];
const CARMINE_MARK = [96, 62],
  CARMINE_BORE = [96, 72];
// Armory v13 R5, handgunKick.ts at b3fcb28. Sample only its registration
// marks, never a turned solid. The old pitch, roll and Marshal's reduced
// ready impulse belong to the gun, independent of sight and fitted barrel.
const SIDEARM = {
  carmine: { length: 40, pitch: 0.44, roll: 0.064 },
  marshal: { length: 41, pitch: 0.53, roll: 0.095, ease: 0.75 },
  undertow: { length: 39, pitch: 0.39, roll: 0.064 },
  equinox: { length: 42, pitch: 0.38, roll: 0.064 },
};
function registration(k, aim, { pitch, roll }) {
  const eye = -7.65;
  const mark = (impulse, x, y, z) => {
    const tilt = impulse * pitch,
      yaw = -0.033 * impulse,
      cant = -roll * impulse;
    const down = (y - 7) * Math.cos(tilt) - (z - 0.82) * Math.sin(tilt);
    const forward = (y - 7) * Math.sin(tilt) + (z - 0.82) * Math.cos(tilt);
    const across = x * Math.cos(yaw) + forward * Math.sin(yaw);
    const depth = (aim ? 18.3 : 30) - 2.88 * impulse + 0.82 + forward * Math.cos(yaw) - x * Math.sin(yaw);
    const sx = (aim ? 0.31 * impulse : 18.7 + 0.7 * impulse) + across * Math.cos(cant) - down * Math.sin(cant);
    const sy =
      (aim ? -eye - 0.31 * impulse : 12.1 - 1.93 * impulse) + 7 + across * Math.sin(cant) + down * Math.cos(cant);
    const focal = aim ? 99 : 64;
    return { x: (focal * sx) / depth, y: (focal * sy) / depth, depth };
  };
  const travel = (...p) => {
    const rest = mark(0, ...p),
      shot = mark(k, ...p);
    return { x: shot.x - rest.x, y: shot.y - rest.y, scale: rest.depth / shot.depth };
  };
  return { eye, mark, travel };
}
function carmineAim(k) {
  const { eye, mark, travel } = registration(k, true, { pitch: 0.147, roll: 0.064 });
  const cap = travel(0, eye, 36.13),
    left = mark(k, -1.89, eye, 1.331),
    right = mark(k, 1.89, eye, 1.331),
    angle = Math.atan2(right.y - left.y, right.x - left.x),
    zoom = travel(0, eye, 4).scale;
  const a = zoom * Math.cos(angle),
    b = zoom * Math.sin(angle),
    x = CARMINE_MARK[0] + cap.x,
    y = CARMINE_MARK[1] + cap.y,
    gap = CARMINE_BORE[1] - CARMINE_MARK[1];
  return { x, y, a, b, from: CARMINE_MARK, port: [x - b * gap, y + a * gap] };
}
// The coded pistols have a shorter slide than R5. Use R5's wrist angle
// and nozzle travel on a single ready sprite. Never split it at the old
// breech, which would also stretch the support hand on these narrower guns.
function readyStrokes(shape) {
  return CARMINE_IMPULSE.map((impulse) => {
    const { eye, travel } = registration(impulse * (shape.ease ?? 1), false, shape);
    const palm = travel(0, 7, 0.82),
      sight = travel(0, eye, 4);
    return { a: 1 + (palm.y - sight.y) / 18, b: (sight.x - palm.x) / 18, ...travel(0, -0.69, shape.length + 1.68) };
  });
}
const STROKES = Object.fromEntries(Object.entries(SIDEARM).map(([id, shape]) => [id, readyStrokes(shape)]));
// The same transformation carries a brake's individual ports, the
// muzzle flash and the point from which the tracer leaves the sprite.
function aroundTip({ a, b }, [x, y], [u, v]) {
  return [x + a * (u - x) - b * (v - y), y + b * (u - x) + a * (v - y)];
}
// Pixel indices denote centers.
function carmineProject(profile, index, [px, py], aim = false) {
  const arc = profile.arcs[+aim][index];
  if (!arc) return [px, py];
  const { a, b, x, y, from } = arc;
  return [x + a * (px - from[0]) - b * (py - from[1]), y + b * (px - from[0]) + a * (py - from[1])];
}
function carmineInverse(profile, index, [px, py], aim = false) {
  const arc = profile.arcs[+aim][index];
  if (!arc) return [Math.round(px), Math.round(py)];
  const { x, y, a, b, from } = arc,
    n = a * a + b * b;
  return [
    Math.round(from[0] + (a * (px - x) + b * (py - y)) / n),
    Math.round(from[1] + (a * (py - y) - b * (px - x)) / n),
  ];
}
function carmineKick(profile, index, point, aim = false) {
  return carmineProject(profile, index, point, aim).map((v, i) => Math.round(v - point[i]) || 0);
}
// Turn about the factory muzzle even when the player fits a longer barrel.
function carmineProfile(at = stand(), tip = 0.42, id = 'carmine', basic = tip) {
  const muzzle = seen(at, [0, 0, tip]).slice(0, 2),
    from = seen(at, [0, 0, basic]).slice(0, 2);
  const ready = STROKES[id].map(({ a, b, x, y }) => {
    const [u, v] = aroundTip({ a, b }, from, muzzle);
    return { a, b, x: from[0] + x, y: from[1] + y, from, port: [u + x, v + y] };
  });
  const arcs = [ready, CARMINE_IMPULSE.map(carmineAim)];
  const delta = (a, p) => a.port.slice(0, 2).map((v, i) => Math.round(v - p[i]) || 0);
  return {
    ms: CARMINE_MS,
    tip: muzzle,
    arcs,
    ready: arcs[0].map((a) => delta(a, muzzle)),
    aim: arcs[1].map((a) => delta(a, CARMINE_BORE)),
    degrees: arcs[0].map((t) => (Math.atan2(t.b, t.a) * 180) / Math.PI),
    pivot: from.map((v) => v + 0.5),
    socket: carmineKick,
    draw: drawCarmine,
    project: carmineProject,
    inverse: carmineInverse,
  };
}
const CARMINE_KICK = carmineProfile();
function drawCarmine(g, profile, index, source, flash, energy, aim = false) {
  g.save();
  g.imageSmoothingEnabled = false;
  const { a, b, x, y, from } = profile.arcs[+aim][index] || profile.arcs[+aim].at(-1);
  g.transform(a, b, -b, a, x + 0.5, y + 0.5);
  g.translate(-from[0] - 0.5, -from[1] - 0.5);
  function paint(c) {
    // The paired grip has eight hidden rows. Continue the buried cuff as
    // in R5 so that even Carmine's highest frame reaches the lower edge.
    if (!aim && b > 0) g.drawImage(c, 0, c.height - 1, c.width, 1, 0, c.height, c.width, 136 - c.height);
    g.drawImage(c, 0, 0);
  }
  paint(source);
  if (flash && energy > 0) {
    g.globalAlpha = energy;
    paint(flash);
  }
  g.restore();
}
function carmineCel(ms) {
  let t = 0,
    i = 0;
  for (const hold of CARMINE_KICK.ms) {
    if (ms < (t += hold)) return i;
    i++;
  }
  return i - 1;
}
// Horizon keeps both sight and receiver on the native Jovian exposure clock.
const HORIZON_KICK = {
  ms: [24, 28, 24, 24, 32, 32, 32, 36, 40, 48],
  ready: [
    [0, 0],
    [1, -2],
    [1, -5],
    [1, -4],
    [1, -2],
    [0, -1],
    [0, 0],
    [0, 1],
    [0, 0],
    [0, 0],
  ],
  aim: [
    [0, 0],
    [0, -2],
    [1, -3],
    [1, -3],
    [1, -1],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  arcs: true,
};
// Four cuts per 80 ms cycle on Aggressive. Impact has room to carry the
// stock back another three pixels and settle before the next round at 250 ms.
const FIRMAMENT_KICK = {
  ms: JOLT.ms,
  ready: [
    [0, 0],
    [1, -3],
    [2, -6],
    [2, -6],
    [1, -5],
    [1, -3],
    [0, -1],
    [0, 1],
    [0, 0],
    [0, 0],
  ],
  aim: [0, -2, -4, -4, -3, -2, -1, 0, 0, 0],
};
const AGGRESSIVE_KICK = {
  ms: FIRMAMENT_KICK.ms,
  ready: [
    [0, 0],
    [1, -2],
    [1, -3],
    [0, -1],
    [0, 0],
    [0, 1],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  aim: [0, -1, -2, -1, 0, 0, 0, 0, 0, 0],
};
// Oracle keeps the reticle, bore and glass on the same held drawing.
// Powered hangs at the shoulder for two cuts. Tempered returns earlier.
const ORACLE_KICK = {
  ms: JOLT.ms,
  ready: [
    [0, 0],
    [1, -3],
    [2, -7],
    [2, -8],
    [2, -8],
    [1, -6],
    [1, -3],
    [0, -1],
    [0, 1],
    [0, 0],
  ],
  aim: [
    [0, 0],
    [0, -2],
    [1, -5],
    [1, -6],
    [1, -6],
    [1, -4],
    [0, -2],
    [0, -1],
    [0, 1],
    [0, 0],
  ],
  arcs: true,
};
const TEMPERED_KICK = {
  ms: ORACLE_KICK.ms,
  ready: [
    [0, 0],
    [1, -3],
    [1, -6],
    [1, -6],
    [1, -4],
    [0, -2],
    [0, 0],
    [0, 1],
    [0, 0],
    [0, 0],
  ],
  aim: [
    [0, 0],
    [0, -2],
    [1, -4],
    [1, -4],
    [0, -3],
    [0, -1],
    [0, 0],
    [0, 1],
    [0, 0],
    [0, 0],
  ],
  arcs: true,
};
// Warden fires one shell on either frame. Rifled holds the crest longer.
// Concussion settles early, before the next shell at 400 ms.
const WARDEN_KICK = {
  ms: JOLT.ms,
  ready: [
    [0, 0],
    [1, -4],
    [2, -7],
    [2, -7],
    [2, -6],
    [1, -4],
    [1, -2],
    [0, -1],
    [0, 1],
    [0, 0],
  ],
  aim: [0, -3, -5, -5, -4, -3, -2, -1, 0, 0],
};
const CONCUSSION_KICK = {
  ms: WARDEN_KICK.ms,
  ready: [
    [0, 0],
    [1, -3],
    [2, -5],
    [1, -4],
    [1, -3],
    [0, -2],
    [0, 0],
    [0, 1],
    [0, 0],
    [0, 0],
  ],
  aim: [0, -2, -3, -3, -2, -1, 0, 0, 0, 0],
};
const kickFor = (variant, id) => {
  if (id === 'horizon') return HORIZON_KICK;
  if (id === 'firmament') return variant === 3 ? AGGRESSIVE_KICK : FIRMAMENT_KICK;
  if (id === 'oracle') return variant === 5 ? TEMPERED_KICK : ORACLE_KICK;
  if (id === 'warden') return variant === 7 ? CONCUSSION_KICK : WARDEN_KICK;
  if (id === 'insurgent') return INSURGENT_KICK;
  if (id === 'rouge') return ROUGE_KICK;
  if (variant < 4 || id === 'longwatch') return JOLT;
  const size = [1, 1, 1.85, 1.45, 1.5][variant >> 1];
  return {
    ...JOLT,
    ready: JOLT.ready.map((v) => v.map((x) => Math.round(x * size))),
    aim: JOLT.aim.map((x) => Math.round(x * size)),
  };
};
const scaleKick = (pair, ease) => pair.map((v) => Math.round(v * ease) || 0);
// The range expects scalar ADS offsets unless supplied with a socket.
// Multiplying Horizon's [x, y] by grip strength loses the entire aimed frame.
function rangeKick(profile, ease = 1) {
  if (profile.socket || !profile.arcs) return profile;
  return {
    ...profile,
    socket: (p, i, _muzzle, aim) => (aim ? p.aim[i] : scaleKick(p.ready[i], ease)),
  };
}
function jolt(ms, ease = 1, profile = JOLT) {
  let i = 0,
    from = 0;
  while (i < profile.ms.length && ms >= from + profile.ms[i]) from += profile.ms[i++];
  return {
    kick: scaleKick(profile.ready[i] || [0, 0], ease),
    drop: profile.arcs ? profile.aim[i] || [0, 0] : [0, Math.round((profile.aim[i] || 0) * ease)],
    light: Math.max(0, 1 - from / 74),
  };
}
// What moves on a picture that otherwise stands still, a step ten times a second: a design's own light on the
// metal, and the laser's.
// The beam is short: it leaves the lens the way the gun points, on the gun's own lines to the crosshair, and tapers
// off within BEAM metres.
// It narrows as it goes and fades from white through lilac to a deep violet, with motes drifting up it, and shows
// only where nothing nearer hides it.
const BEAM = 1.5;
const LIGHT = [
  [122, 62, 214],
  [170, 104, 250],
  [214, 170, 255],
  [250, 240, 255],
]; // from the glow about it to its heart
const JOVIAN_BEAM = [
  [38, 63, 210],
  [63, 119, 255],
  [93, 200, 255],
  [227, 250, 255],
];
const JADE_BEAM = [
  [9, 120, 80],
  [25, 196, 113],
  [89, 247, 163],
  [222, 255, 238],
];
const RUBY_BEAM = [
  [168, 8, 27],
  [240, 23, 41],
  [255, 73, 62],
  [255, 220, 179],
];
function beam(px, { body, hand, at, rows, coat }, lens, step) {
  const light =
    coat?.optics === CLARET_GLASS
      ? RUBY_BEAM
      : coat?.optics === JOVIAN_GLASS
        ? JOVIAN_BEAM
        : coat?.optics === SATURNIAN_GLASS
          ? JADE_BEAM
          : LIGHT;
  const from = at.R.map((r, i) => V.dot(r, lens) + at.T[i]),
    way = at.R.map((r) => r[2]);
  if (from[2] < 0.05) return;
  const far = way[2] < 0 ? Math.min(BEAM, ((from[2] - 0.05) / -way[2]) * 0.98) : BEAM,
    to = V.add(from, V.mul(way, far)),
    onto = (p) => [CX + (F * p[0]) / p[2], CY - (F * p[1]) / p[2], p[2]],
    a = onto(from),
    b = onto(to),
    n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))),
    steep = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
  const lay = (x, y, d, c, alpha) => {
    if (x < 0 || y < 0 || x >= 192 || y >= rows) return;
    const i = y * 192 + x;
    if ((body.z[i] && body.z[i] < d) || (hand && hand.z[i] > 0 && hand.z[i] < d)) return;
    const j = i * 4,
      was = (px[j + 3] / 255) * (1 - alpha),
      all = alpha + was;
    for (let k = 0; k < 3; k++) px[j + k] = (light[c][k] * alpha + px[j + k] * was) / all;
    px[j + 3] = all * 255;
  };
  for (let i = 0; i < n; i++) {
    const t = i / n,
      d = 1 / (1 / a[2] + (1 / b[2] - 1 / a[2]) * t),
      x = Math.floor(a[0] + (b[0] - a[0]) * t),
      y = Math.floor(a[1] + (b[1] - a[1]) * t),
      mote = cell(i - Math.floor(step * 1.5), 5) < 0.2,
      side = (s, c, alpha) => lay(x + (steep ? s : 0), y + (steep ? 0 : s), d, c, alpha);
    lay(x, y, d, Math.min(3, (t < 0.35 ? 3 : t < 0.55 ? 2 : t < 0.8 ? 1 : 0) + mote), 1 - 0.75 * t * t);
    if (t < 0.65) for (const s of [-1, 1]) side(s, t < 0.45 ? 1 : 0, (0.8 - t) * (mote ? 1.2 : 1));
    if (t < 0.4) for (const s of [-2, 2]) side(s, 0, 0.2);
  }
}
// The same picture under a light (`lit`, stack.js), brought up to it.
function relight(l, g) {
  const px = l.image.data;
  // An unlit facet still needs this step's moving paint. Leave transparent glass to the base picture.
  for (let i = 0; i < g.v.length; i++)
    if (l.plain[i * 4 + 3] === 255) shine(px, g.data, i, g.v[i], g.fire, g.photonic, g.blue);
}
// The picture as it is at a step. `log` is its paint that moves (stack.js), `plain` the picture before any of it.
function enliven(l, step) {
  if (l.step === step || (!l.log && !l.lens)) return l;
  l.step = step;
  const px = l.image.data;
  px.set(l.plain);
  if (l.log)
    for (let q = l.log, n = 0; n < q.length; n += 6) {
      const c = l.coat.shade(q[n + 1], q[n + 2], [q[n + 3], q[n + 4], q[n + 5]], 0, 0, step),
        j = q[n] * 4;
      px[j] = c[0];
      px[j + 1] = c[1];
      px[j + 2] = c[2];
    }
  if (l.lens) beam(px, l, l.lens, step);
  return l;
}
// The laser's light alone, for the play area, which lays it under the gun: light takes no colour from the room.
function ray(l, step) {
  const g = new ImageData(192, l.rows);
  beam(g.data, l, l.lens, step);
  return g;
}
