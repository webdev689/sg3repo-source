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
const CARMINE_PIN = [141, 91],
  CARMINE_MARK = [96, 62],
  CARMINE_BORE = [96, 72],
  CARMINE_BREECH = 139;
function carmineArc(k, aim, tip) {
  const eye = -7.65,
    length = 40,
    front = 3.2,
    focal = aim ? 99 : 64;
  const mark = (impulse, x, y, z) => {
    const tilt = impulse * (aim ? 0.147 : 0.44),
      yaw = -0.033 * impulse,
      cant = -0.064 * impulse;
    const down = (y - 7) * Math.cos(tilt) - (z - 0.82) * Math.sin(tilt);
    const forward = (y - 7) * Math.sin(tilt) + (z - 0.82) * Math.cos(tilt);
    const across = x * Math.cos(yaw) + forward * Math.sin(yaw);
    const depth = (aim ? 18.3 : 30) - 2.88 * impulse + 0.82 + forward * Math.cos(yaw) - x * Math.sin(yaw);
    const sx = (aim ? 0.31 * impulse : 18.7 + 0.7 * impulse) + across * Math.cos(cant) - down * Math.sin(cant);
    const sy =
      (aim ? -eye - 0.31 * impulse : 12.1 - 1.93 * impulse) + 7 + across * Math.sin(cant) + down * Math.cos(cant);
    return { x: (focal * sx) / depth, y: (focal * sy) / depth, depth };
  };
  const travel = (...p) => {
    const rest = mark(0, ...p),
      shot = mark(k, ...p);
    return { x: shot.x - rest.x, y: shot.y - rest.y, scale: rest.depth / shot.depth };
  };
  if (aim) {
    const cap = travel(0, eye, length - front - 0.67),
      left = mark(k, -1.89, eye, 1.331),
      right = mark(k, 1.89, eye, 1.331);
    const angle = Math.atan2(right.y - left.y, right.x - left.x),
      zoom = travel(0, eye, 4).scale;
    const a = zoom * Math.cos(angle),
      b = zoom * Math.sin(angle),
      x = CARMINE_MARK[0] + cap.x,
      y = CARMINE_MARK[1] + cap.y;
    const gap = CARMINE_BORE[1] - CARMINE_MARK[1];
    return { x, y, a, b, port: [x - b * gap, y + a * gap] };
  }
  const palm = travel(0, 7, 0.82),
    sight = travel(0, eye, 4),
    muzzle = travel(0, -0.69, length + 1.68);
  const x = CARMINE_PIN[0] + palm.x,
    y = CARMINE_PIN[1] + palm.y;
  const a = 1 + (palm.y - sight.y) / 18,
    b = (sight.x - palm.x) / 18;
  const port = [tip[0] + muzzle.x, tip[1] + muzzle.y],
    u = port[0] - x,
    v = port[1] - y,
    n = a * a + b * b;
  const span = tip[0] + 0.5 - CARMINE_BREECH;
  const barrel = {
    along: 1 + ((a * u + b * v) / n - (tip[0] - CARMINE_PIN[0])) / span,
    across: ((a * v - b * u) / n - (tip[1] - CARMINE_PIN[1])) / span,
  };
  return { x, y, a, b, port, barrel };
}
// Pixel indices denote centers. Only the exposed forward metal is shortened
// or extended by pitch. Both palms and the fixed cell travel with the rear frame.
// The cell (3) shares a one-pixel leading bevel with the handguard. Take
// that edge with it so foreshortening cannot pull the corner off the cell.
const carmineRigid = (mask, i) => mask && (mask[i] || (i >= 0 && i % 192 < 191 && mask[i + 1] === 3));
function carmineProject(profile, index, [px, py], aim = false) {
  const arc = profile.arcs[+aim][index];
  if (!arc) return [px, py];
  const { a, b, x, y, barrel } = arc,
    [ox, oy] = aim ? CARMINE_MARK : CARMINE_PIN;
  const f = px + 0.5 - CARMINE_BREECH;
  if (barrel && f < 0 && !carmineRigid(profile.handMask, Math.round(py) * 192 + Math.round(px))) {
    px += (barrel.along - 1) * f;
    py += barrel.across * f;
  }
  return [x + a * (px - ox) - b * (py - oy), y + b * (px - ox) + a * (py - oy)];
}
function carmineInverse(profile, index, [px, py], aim = false) {
  const arc = profile.arcs[+aim][index];
  if (!arc) return [Math.round(px), Math.round(py)];
  const { x, y, a, b, barrel } = arc,
    [ox, oy] = aim ? CARMINE_MARK : CARMINE_PIN,
    n = a * a + b * b;
  let u = ox + (a * (px - x) + b * (py - y)) / n,
    v = oy + (a * (py - y) - b * (px - x)) / n;
  const f = u + 0.5 - CARMINE_BREECH;
  if (barrel && f < 0) {
    const i = Math.round(u),
      j = Math.round(v);
    if (i >= 0 && i < 192 && carmineRigid(profile.handMask, j * 192 + i)) return [i, j];
    u += (1 / barrel.along - 1) * f;
    v -= (f * barrel.across) / barrel.along;
  }
  return [Math.round(u), Math.round(v)];
}
function carmineKick(profile, index, point, aim = false) {
  return carmineProject(profile, index, point, aim).map((v, i) => Math.round(v - point[i]) || 0);
}
function carmineProfile(tip = [120, 66], handMask) {
  const arcs = [false, true].map((aim) => CARMINE_IMPULSE.map((k) => carmineArc(k, aim, tip)));
  const delta = (a, p) => a.port.map((v, i) => Math.round(v - p[i]) || 0);
  return {
    ms: CARMINE_MS,
    tip,
    handMask,
    arcs,
    ready: arcs[0].map((a) => delta(a, tip)),
    aim: arcs[1].map((a) => delta(a, CARMINE_BORE)),
    degrees: arcs[0].map((t) => (Math.atan2(t.b, t.a) * 180) / Math.PI),
    pivot: CARMINE_PIN.map((v) => v + 0.5),
    socket: carmineKick,
    draw: drawCarmine,
    project: carmineProject,
    inverse: carmineInverse,
  };
}
const CARMINE_KICK = carmineProfile();
// Extend the buried cuff hems in their own directions. Read only the
// selected hand mask. Skin and bionic silhouettes need not be identical.
function carminePlate(source, { handMask, arcs }) {
  const w = source.width,
    h = source.height;
  // Inverse-project the lower corner farthest from the wrist. The range
  // packs the eight walking rows as well, even on the highest firing pose.
  const over = arcs[0].map(({ x, y, a, b }) =>
    Math.max(
      0,
      Math.ceil(CARMINE_PIN[1] + 0.5 + (a * (h - y - 0.5) + b * (x + 0.5 - (b < 0 ? w : 0))) / (a * a + b * b) - h),
    ),
  );
  const rows = Math.max(...over);
  function make(height) {
    const c =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(w, height)
        : source.ownerDocument
          ? source.ownerDocument.createElement('canvas')
          : new source.constructor(w, height);
    c.width = w;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }
  const mask = make(h),
    pixels = mask.createImageData(w, h),
    palm = make(h + rows),
    gun = make(h);
  if (handMask) for (let i = 0; i < handMask.length; i++) if (carmineRigid(handMask, i)) pixels.data[4 * i + 3] = 255;
  mask.putImageData(pixels, 0, 0);
  const edges = (row) => {
    const spans = [],
      solid = (x) => x < w && handMask?.[row * w + x];
    for (let x = 0; x < w; x++)
      if (solid(x)) {
        const left = x;
        while (solid(x)) x++;
        spans.push([left, x]);
      }
    return spans;
  };
  const above = edges(h - 5),
    hem = edges(h - 1).map(([l, r]) => {
      const [a, b] = above.find(([i, j]) => i < r && j > l) || [l, r];
      const slope = (d) => Math.max(-1.5, Math.min(1.5, d / 4));
      return [l, r, slope(l - a), slope(r - b)];
    });
  return (source, flash, energy, index) => {
    gun.clearRect(0, 0, w, h);
    gun.drawImage(source, 0, 0);
    if (flash && energy > 0) {
      gun.globalAlpha = energy;
      gun.drawImage(flash, 0, 0);
      gun.globalAlpha = 1;
    }
    palm.clearRect(0, 0, w, h + rows);
    palm.drawImage(gun.canvas, 0, 0);
    palm.globalCompositeOperation = 'destination-in';
    palm.drawImage(mask.canvas, 0, 0);
    palm.globalCompositeOperation = 'source-over';
    for (const [l, r, dl, dr] of hem)
      for (let j = 1; j <= over[index]; j++) {
        const a = l + Math.round(j * dl),
          b = r + Math.round(j * dr);
        if (b > a) palm.drawImage(gun.canvas, l, h - 1, r - l, 1, a, h - 1 + j, b - a, 1);
      }
    gun.globalCompositeOperation = 'destination-out';
    gun.drawImage(mask.canvas, 0, 0);
    gun.globalCompositeOperation = 'source-over';
    return [gun.canvas, palm.canvas];
  };
}
function drawCarmine(g, profile, index, source, flash, energy, aim = false) {
  const { a, b, x, y, barrel } = profile.arcs[+aim][index] || profile.arcs[+aim].at(-1);
  const [ox, oy] = aim ? CARMINE_MARK : CARMINE_PIN;
  g.save();
  g.imageSmoothingEnabled = false;
  g.transform(a, b, -b, a, x + 0.5, y + 0.5);
  g.translate(-ox - 0.5, -oy - 0.5);
  if (aim) {
    // The model is a rest exposure. R5's pre-painted axial lift is zero.
    g.drawImage(source, 0, 0);
    if (flash && energy > 0) {
      g.globalAlpha = energy;
      g.drawImage(flash, 0, 0);
    }
  } else {
    const plate = (profile.plate ??= carminePlate(source, profile));
    const [gun, palm] = plate(source, flash, energy, index),
      cut = CARMINE_BREECH,
      r = gun.width - cut;
    // Retain the lit underside behind the fixed cell and hands. Forward
    // metal can move clear of their outlines as the receiver pitches.
    const edge = CARMINE_BORE[1],
      h = gun.height - edge;
    if (profile.handMask && h > 0) g.drawImage(gun, 0, edge, cut, h, 0, edge, cut, h);
    g.drawImage(palm, 0, 0);
    g.drawImage(gun, cut, 0, r, gun.height, cut, 0, r, gun.height);
    g.translate(cut, 0);
    g.transform(barrel.along, barrel.across, 0, 1, 0, 0);
    g.drawImage(gun, 0, 0, cut, gun.height, -cut, 0, cut, gun.height);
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
const kickFor = (variant, id, sight, tip, handMask) => {
  if (id === 'carmine' || id === 'marshal') return carmineProfile(tip, handMask);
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
function jolt(ms, ease = 1, profile = JOLT) {
  let i = 0,
    from = 0;
  while (i < profile.ms.length && ms >= from + profile.ms[i]) from += profile.ms[i++];
  return {
    kick: (profile.ready[i] || [0, 0]).map((v) => Math.round(v * ease) || 0),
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
const RUBY_BEAM = [
  [168, 8, 27],
  [240, 23, 41],
  [255, 73, 62],
  [255, 220, 179],
];
function beam(px, { body, hand, at, rows, coat }, lens, step) {
  const light = coat?.optics === CLARET_GLASS ? RUBY_BEAM : LIGHT;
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
  for (let i = 0; i < g.v.length; i++)
    if (l.plain[i * 4 + 3] === 255 && g.v[i]) shine(px, g.data, i, g.v[i], g.fire, g.photonic);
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
