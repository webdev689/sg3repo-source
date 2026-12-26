// A shot, drawn by the pixel: the fire at the muzzle, its sparks and smoke, and the spent case. All of it stands in
// the gun's own space, in metres, and is seen as the gun is, so that a barrel's fire goes the way its own holes
// point, and a case turns over and shrinks as it flies. It is one picture, laid behind the gun, which covers it. No
// two shots are the same, and what one leaves in the air outlives the next. Ages are in seconds.
{
  const ramp = (s) => s.split(' ').map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const HULL = ramp('17111d 251c2b 3e344f 635272 937bb0 bca9cb e6d8ef faf6ff');
  const FLAME = ramp('3a0f0c 7a1f12 c23a16 ee6a1c ff9a34 ffc85e ffeaa6 fffdf0'),
    SMOKE = ramp('191a22 262833 383b48 4f5361 6b707e 8b909c acb0ba d2d5dc'),
    EMBERS = ramp('22120f 3d1d16 64301d 934c26 c47436 e6a35a fbd090 fff0d0'),
    BRASS = ramp('1d100a 4a2a14 77491f a8702f cf9743 ebbf69 f7dc97 fff4cc');
  // The picture reaches this far past the gun's own on both sides, for a wide screen.
  const SIDE = 48,
    W = 192 + 2 * SIDE,
    OX = CX + SIDE,
    GRAVITY = 9.8,
    G = Math.PI / 180,
    mix = (a, b, t) => a + (b - a) * t,
    held = (a, b, v) => Math.max(a, Math.min(b, v));
  // A number from 0 to 1, always the same for the same shot and use.
  const lot = (seed, n) => {
    let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(n + 17, 0xc2b2ae35);
    h ^= h >>> 13;
    h = Math.imul(h, 0x27d4eb2f);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  };
  const grain = (x, y, s) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j,
      a = u * u * (3 - 2 * u),
      b = v * v * (3 - 2 * v),
      q = (m, n) => lot(s, (i + m) * 157 + (j + n) * 7919);
    return mix(mix(q(0, 0), q(1, 0), a), mix(q(0, 1), q(1, 1), a), b);
  };
  // How a tongue of fire burns out, a picture at a time: until when, from where to where along its length it burns,
  // how wide, its tones from root to tip; then the ball of gas behind it, its size, how far on it has gone and its
  // tone.
  const BURN = [
    [0.018, 0, 1, 1, 7.4, 3.2, 1, 0.012, 7.6],
    [0.036, 0.3, 1.05, 0.6, 5.4, 2, 0.7, 0.03, 5.2],
  ];
  // The way each kind of muzzle throws it: where along the barrel a tongue starts, back from its end, its direction,
  // its length.
  const FIRES = {
    // Out of the slots round a flash hider: a small uneven star, close about the muzzle.
    star: (seed) => {
      const turn = lot(seed, 1) * 90,
        big = mix(0.8, 1.1, lot(seed, 2));
      return {
        ball: 0.021 * big,
        sparks: 2,
        smoke: 2,
        tongues: [0, 1, 2, 3].map((i) => {
          const a = (turn + i * 90 + (lot(seed, 10 + i) - 0.5) * 40) * G,
            out = mix(50, 70, lot(seed, 20 + i)) * G;
          return [
            0.01,
            [Math.cos(a) * Math.sin(out), Math.sin(a) * Math.sin(out), Math.cos(out)],
            mix(0.045, 0.09, lot(seed, 30 + i)) * big,
            0.016,
          ];
        }),
      };
    },
    // Out of a brake's two open chambers, a short fan to either side, swept back toward the hand.
    sides: (seed) => {
      const big = mix(0.86, 1.14, lot(seed, 2));
      return {
        ball: 0.016 * big,
        sparks: 3,
        smoke: 2,
        tongues: [-1, 1].flatMap((s) =>
          [0, 1].map((i) => [
            i ? 0.27 : 0.125,
            V.unit([s, 0.12 + (lot(seed, 10 + i * 2 + s) - 0.5) * 0.4, -0.25]),
            mix(0.06, 0.11, lot(seed, 20 + i * 2 + s)) * big,
            0.017,
          ]),
        ),
      };
    },
    // Nothing but a breath of smoke gets out of a silencer.
    none: () => ({ ball: 0, sparks: 0, smoke: 1, tongues: [] }),
  };
  const buffer = new ImageData(W, 136),
    px = buffer.data,
    heat = new Float32Array(W * 136),
    fog = new Float32Array(W * 136),
    side = new Float32Array(W * 136),
    best = new Float32Array(W * 136);
  const HOLES = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const put = (x, y, c, a = 255) => {
    if (x < 0 || y < 0 || x >= W || y >= 136) return;
    const j = (y * W + x) * 4,
      b = a / 255,
      was = (px[j + 3] / 255) * (1 - b),
      all = b + was;
    for (let k = 0; k < 3; k++) px[j + k] = (c[k] * b + px[j + k] * was) / all;
    px[j + 3] = all * 255;
  };
  const { ION, opacity, photonic } = crimsonDischarge({ ramp, mix, held, lot });
  // Soldier sprites supply their own projected muzzle and bore direction.
  // 'size' is the length of the main streak in native side-view pixels.
  // 'profile' is the projected bore length / full length. A zero-length
  // direction also selects an end-on muzzle. No canvas required for a bake.
  function spritePixels(draw, colors, alpha, shots, options, pixel) {
    const { x, y, dx = 1, dy = 0, size = 18, barrel = 0, calm } = options;
    if (!shots.length || calm || size <= 0) return;
    // Local indices allow negative sprite offsets and arbitrary atlas positions.
    const radius = Math.ceil(4 * size) + 4,
      width = 2 * radius;
    const left = Math.floor(x) - radius,
      top = Math.floor(y) - radius,
      lit = new Map();
    draw(shots, { ...options, dx, dy, size, barrel }, (i, j, v) => {
      const p = i - left + (j - top) * width;
      if (v > (lit.get(p) || 0)) lit.set(p, v);
    });
    for (const [p, v] of lit) pixel((p % width) + left, Math.floor(p / width) + top, ...colors[v], alpha[v]);
  }
  function claretPixels(shots, options, pixel) {
    spritePixels(photonic, ION, opacity, shots, options, pixel);
  }
  function sanguinePixels(shots, options, pixel) {
    claretPixels(shots, { ...options, heavy: true }, pixel);
  }
  function rougePixels(shots, options, pixel) {
    claretPixels(shots, { ...options, sniper: true }, pixel);
  }
  function insurgentPixels(shots, options, pixel) {
    claretPixels(shots, { ...options, shotgun: true }, pixel);
  }
  function carminePixels(shots, options, pixel) {
    claretPixels(shots, { ...options, pistol: true }, pixel);
  }
  function claretSide(ctx, shots, options) {
    ctx.save();
    claretPixels(shots, options, (x, y, r, g, b, a) => {
      ctx.fillStyle = 'rgba(' + [r, g, b, a / 255] + ')';
      ctx.fillRect(x, y, 1, 1);
    });
    ctx.restore();
  }
  const changed = new Uint32Array(W * 136),
    ionHeat = new Uint8Array(W * 136);
  const nozzle =
    (at, kick) =>
    (depth, lateral = 0, height = 0) => {
      const q = at.R.map((r, i) => r[2] * depth + r[0] * lateral + r[1] * height + at.T[i]);
      return [OX + (F * q[0]) / q[2] + kick[0], CY - (F * q[1]) / q[2] + kick[1]];
    };
  const { furrowPixels, thresherPixels, solsticePixels, sicklePixels, equinoxPixels, saturnianShot } =
    saturnianDischarge({
      ramp,
      lot,
      held,
      spritePixels,
      nozzle,
      OX,
      CY,
      put,
    });
  function claretShot(
    shots,
    { heavy, sniper, shotgun, concussion, pistol, quickdraw, at, tip, fire, aimed, marked, kick },
  ) {
    const project = nozzle(at, kick);
    // The same projected sockets drive the sprite, the plasma core and both
    // brake vents. Anchor the flash to the actual kick provided by the range.
    const [x, y] = project(tip);
    const cel = pistol ? carmineCel(shots.at(-1).age * 1000 + 0.000001) : 0;
    const base = [x - SIDE - kick[0], y - kick[1]];
    const profile = pistol ? carmineProfile(at, tip) : null;
    const arc = profile?.arcs[aimed ? 1 : 0][cel],
      spin = arc ? Math.atan2(arc.b, arc.a) : 0;
    const origin = pistol ? profile.project(profile, cel, base, !!aimed) : base;
    const along = (depth) => {
      const p = project(depth);
      if (!pistol) return p;
      const q = profile.project(profile, cel, [p[0] - SIDE - kick[0], p[1] - kick[1]], !!aimed);
      return [x + q[0] - origin[0], y + q[1] - origin[1]];
    };
    const [a, b] = along(tip + 0.8);
    const eye = aimed ? (marked ? 4 : aimed === 1.4 ? 2 : 3) : 1;
    const barrel = fire === 'sides' ? 2 : fire === 'none' ? 1 : 0;
    const ports = barrel === 2 ? [along(tip - 0.101), along(tip - 0.229)] : null;
    const size = pistol ? 16 : sniper ? 19 : shotgun || barrel === 2 ? 18 : 17;
    let count = 0;
    photonic(
      shots,
      {
        x,
        y,
        dx: a - x,
        dy: b - y,
        size,
        barrel,
        ports,
        spin,
        eye,
        heavy,
        sniper,
        shotgun,
        concussion,
        pistol,
        quickdraw,
      },
      (i, j, v) => {
        if (i < 0 || i >= W || j < 0 || j >= 136) return;
        const holo = pistol && aimed;
        const X = i + 0.5 - OX - (holo ? arc.x - 96 : kick[0]),
          Y = j + 0.5 - (holo ? arc.y : CY + kick[1]);
        if (holo && X * X + Y * Y < 35 * (arc.a * arc.a + arc.b * arc.b)) return;
        if ((shotgun || pistol) && eye === 2 && Math.abs(X) < 5) return;
        if (
          (i + 0.5 - OX) ** 2 + (j + 0.5 - (holo ? 62 : CY)) ** 2 < 30 ||
          X * X + Y * Y < (eye >= 3 ? 100 : 30) ||
          (marked && aimed && Math.abs(X) < 7)
        )
          return;
        const p = i + j * W;
        if (!ionHeat[p]) changed[count++] = p;
        if (v > ionHeat[p]) ionHeat[p] = v;
      },
    );
    for (let n = 0; n < count; n++) {
      const p = changed[n],
        v = ionHeat[p];
      put(p % W, Math.floor(p / W), ION[v], opacity[v]);
      ionHeat[p] = 0;
    }
  }
  // `shots`: [{age,seed}], the newest last. The view: `at` where the gun stands, `tip` the end of its barrel, `port`
  // its ejection port and `fire` how its barrel burns. `aimed`, when the eye is over the bore, is how much further
  // the fire reaches out from behind the sight; more is then kept clear about the crosshair, and the smoke parts to
  // either side. `rim` is the sight's right edge in each row: what comes from the port shows only past it, never
  // through the glass. `marked`: its reticle goes on down to that edge, so no tongue runs up it. `kick` is how far
  // the gun has jumped, in pixels; `calm`, no fire.
  function shoot(shots, view) {
    const { id, calm, loose } = view;
    if (view.kind === 'Saturnian') {
      px.fill(0);
      if (!calm && !loose && shots.length) saturnianShot(shots, view);
      return buffer;
    }
    const { at, tip, port, fire, aimed, rim, marked, kick = [0, 0], concussion, quickdraw } = view;
    if (['claret', 'sanguine', 'rouge', 'insurgent', 'carmine'].includes(id)) {
      px.fill(0);
      if (!calm && !loose && shots.length)
        claretShot(shots, {
          heavy: id === 'sanguine',
          sniper: id === 'rouge',
          shotgun: id === 'insurgent',
          concussion,
          pistol: id === 'carmine',
          quickdraw,
          at,
          tip,
          fire,
          aimed,
          marked,
          kick,
        });
      return buffer;
    }
    px.fill(0);
    // The handgun's zoom centers the raised hologram, while hip fire uses
    // the view center. Keep both the point of aim and the moving ring clear.
    const holo = aimed && id === 'marshal',
      mark = holo ? CARMINE_MARK[1] : CY,
      arc = holo && shots.length ? CARMINE_KICK.arcs[1][carmineCel(shots.at(-1).age * 1000)] : null,
      room = aimed ? 5 : 0,
      past = (x, y) => !aimed || !(x - SIDE <= rim[y]),
      eye = (p) => at.R.map((r, i) => V.dot(r, p) + at.T[i]),
      onto = (p) => {
        const q = eye(p);
        return [OX + (F * q[0]) / q[2], CY - (F * q[1]) / q[2], q[2]];
      },
      far = (x, y) => {
        const distance = Math.hypot(x - OX, y - mark);
        return arc ? Math.min(distance, Math.hypot(x - SIDE - arc.x, y - arc.y)) : distance;
      },
      clear = (x, y, r) => held(0, 1, (far(x + 0.5, y + 0.5) - r - room) / 6);
    const last = shots.length - 1,
      end = [0, 0, tip],
      hidden = far(...onto(end)) < 12;
    // Smoke: soft lumps that leave the muzzle fast, slow at once, then rise and drift to the right, thinning until
    // they part.
    fog.fill(0);
    best.fill(0);
    let box = [W, 136, 0, 0],
      lit = 0;
    const lump = (p, r, thick, seed) => {
      const [x, y, z] = onto(p),
        R = (r * F) / z;
      if (z < 0.05 || R < 0.7) return;
      const x0 = Math.max(0, Math.floor(x - R)),
        x1 = Math.min(W - 1, Math.ceil(x + R)),
        y0 = Math.max(0, Math.floor(y - R)),
        y1 = Math.min(135, Math.ceil(y + R));
      if (x0 > x1 || y0 > y1) return;
      box = [Math.min(box[0], x0), Math.min(box[1], y0), Math.max(box[2], x1), Math.max(box[3], y1)];
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const d = ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2) / (R * R);
          if (d >= 1) continue;
          const n = grain((i - x) * 0.3 + 40, (j - y) * 0.3 + 40, seed),
            h = Math.sqrt(1 - d) * (0.3 + 1.4 * n),
            a = h * thick,
            q = j * W + i;
          fog[q] += a;
          if (a > best[q]) {
            best[q] = a;
            side[q] = (((x - i - 0.5) * 0.62 + (y - j - 0.5) * 0.78) / R) * 1.15 + (n - 0.5) * 1.7;
          }
        }
    };
    shots.forEach(({ age, seed }, n) => {
      const f = FIRES[fire](seed),
        t = age - 0.018;
      for (let i = 0; i < f.smoke; i++) {
        const life = mix(0.2, 0.36, lot(seed, 40 + i)),
          u = t / life;
        if (u < 0 || u > 1) continue;
        const slow = 1 - Math.exp(-t * 11),
          a = lot(seed, 50 + i) * 360 * G,
          wide = mix(0.02, 0.075, lot(seed, 60 + i)) * slow;
        lump(
          [
            Math.cos(a) * wide * (aimed ? 2.6 : 1) +
              (aimed ? (i % 2 ? 0.34 : -0.26) * slow * mix(0.3, 1, lot(seed, 75 + i)) : 0) +
              0.1 * t,
            Math.sin(a) * wide * 0.7 + 0.02 * slow + 0.17 * t,
            tip + mix(0.04, 0.34, lot(seed, 70 + i)) * slow,
          ],
          mix(0.014, 0.036, 1 - Math.exp(-t * 7)),
          mix(0.86, 0.34, u) * (aimed ? 0.72 : 1),
          seed + i,
        );
      }
      if (n === last && !calm && f.ball) lit = held(0, 1, 1 - age / 0.036);
    });
    const [mx, my] = onto(end);
    for (let y = box[1]; y <= box[3]; y++)
      for (let x = box[0]; x <= box[2]; x++) {
        const v = fog[y * W + x] * clear(x, y, 4);
        if (v < 0.42 + (HOLES[(y & 3) * 4 + (x & 3)] - 7.5) * 0.022) continue;
        const up = held(-1, 1, side[y * W + x]);
        const near = lit * held(0, 1, 1.25 - Math.hypot(x - mx, y - my) / 15),
          tone = held(0, 7, Math.round(3.1 + up * 2.5 + near * (aimed ? 1.6 : 2.2)));
        put(x, y, (near > 0.5 ? EMBERS : SMOKE)[tone], v > 1.05 ? 170 : v > 0.7 ? 128 : 84);
      }
    for (const { age, seed } of shots) {
      const f = FIRES[fire](seed);
      // Sparks: grains of burning powder, each a short streak the way it flies, cooling as it goes.
      if (!calm)
        for (let i = 0; i < f.sparks; i++) {
          const life = mix(0.06, 0.14, lot(seed, 80 + i)),
            u = age / life;
          if (u >= 1) continue;
          const a = lot(seed, 90 + i) * 360 * G,
            out = mix(20, 78, lot(seed, 100 + i)) * G,
            v = mix(1.2, 3.1, lot(seed, 110 + i)),
            d =
              fire === 'sides'
                ? [Math.sign(Math.cos(a)) * Math.sin(out), Math.sin(a) * 0.4, 0.3]
                : [Math.cos(a) * Math.sin(out), Math.sin(a) * Math.sin(out), Math.cos(out)];
          const spot = (t) => {
              const s = ((1 - Math.exp(-t * 7)) / 7) * v;
              return onto([d[0] * s, d[1] * s - GRAVITY * t * t * 0.35, tip + d[2] * s]);
            },
            p = spot(age),
            q = spot(Math.max(0, age - 0.011)),
            n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1])));
          for (let k = 0; k < n; k++) {
            const X = Math.floor(mix(p[0], q[0], k / n)),
              Y = Math.floor(mix(p[1], q[1], k / n));
            if (clear(X, Y, hidden ? 6 : 3) > 0.4) put(X, Y, FLAME[held(1, 7, Math.round(7.2 - u * 5.4 - k))]);
          }
        }
      // Fire.
      const c = BURN.findIndex((b) => age < b[0]);
      if (calm || c < 0 || !f.ball) continue;
      const [, from, to, width, hot, cool, ball, on, glow] = BURN[c];
      heat.fill(0);
      let x0 = W,
        x1 = 0,
        y0 = 136,
        y1 = 0;
      const burn = (a, b, ra, rb, h0, h1, rough, s) => {
        const vx = b[0] - a[0],
          vy = b[1] - a[1],
          vv = vx * vx + vy * vy + 1e-6,
          R = Math.max(ra, rb) + 2,
          l = Math.max(0, Math.floor(Math.min(a[0], b[0]) - R)),
          r = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0]) + R)),
          o = Math.max(0, Math.floor(Math.min(a[1], b[1]) - R)),
          e = Math.min(135, Math.ceil(Math.max(a[1], b[1]) + R));
        x0 = Math.min(x0, l);
        x1 = Math.max(x1, r);
        y0 = Math.min(y0, o);
        y1 = Math.max(y1, e);
        for (let y = o; y <= e; y++)
          for (let x = l; x <= r; x++) {
            const ux = x + 0.5 - a[0],
              uy = y + 0.5 - a[1],
              t = held(0, 1, (ux * vx + uy * vy) / vv),
              d = Math.hypot(ux - t * vx, uy - t * vy),
              q = Math.max(
                0.62,
                mix(ra, rb, t < 0.22 ? 0.22 - t * 0.5 : t) * (1 + rough * (grain(x * 0.4, y * 0.4, s) - 0.5) * 2),
              );
            if (d > q) continue;
            const v = mix(h0, h1, t) - (d / q) ** 2 * 3.4;
            if (v > heat[y * W + x]) heat[y * W + x] = v;
          }
      };
      const jump = (p) => {
        const q = onto(p);
        return [q[0] + kick[0], q[1] + kick[1], q[2]];
      };
      f.tongues.forEach(([back, d, length, thick], i) => {
        const long = length * (aimed || 1) * (marked && d[1] > 0 && Math.abs(d[0]) < 0.5 * d[1] ? 0.35 : 1),
          root = [0, 0, tip - back],
          a = jump(V.add(root, V.mul(d, long * from))),
          b = jump(V.add(root, V.mul(d, long * to))),
          r = (thick * width * F) / a[2]; // none reaches the crosshair, but where the sight itself stands between them
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let cut = 1;
        if (!hidden)
          for (let s = 0; s <= 1; s += 0.05)
            if (far(mix(a[0], b[0], s), mix(a[1], b[1], s)) < 7.5 + room) {
              cut = s;
              break;
            }
        if (cut < 0.12 || L < 0.5) return;
        burn(
          a,
          [mix(a[0], b[0], cut), mix(a[1], b[1], cut)],
          r * (c ? 0.75 : 1),
          r * 0.1,
          hot,
          cool,
          0.4,
          seed + i * 3 + c,
        );
      });
      for (let i = 0; i < 3; i++) {
        const a = (lot(seed, 120 + i) * 360 + c * 40) * G,
          o = f.ball * (i ? 0.62 : 0) * (1 + c * 0.35),
          p = jump([Math.cos(a) * o, Math.sin(a) * o, tip + on]),
          r = (f.ball * ball * (i ? 0.66 : 1) * F) / p[2];
        burn(p, p, r, r, glow - (i ? 0.5 : 0), glow, 0.3 + c * 0.22, seed + 40 + i + c);
      }
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const v = Math.round(heat[y * W + x]);
          if (
            v < 1 ||
            (aimed && far(x + 0.5, y + 0.5) < (hidden && y < mark + 2 ? 11 : 4)) ||
            (c > 1 && grain(x * 0.8, y * 0.8, seed + c) < (c - 1) * 0.24)
          )
            continue;
          put(x, y, FLAME[Math.min(7, v)], v > 2 ? 255 : v > 1 ? 225 : 150);
        }
    }
    if (id === 'marshal') return buffer;
    const shell = id === 'breacher';
    // Cases: turned brass, thrown out to the right, up and a little ahead, end over end. The mouth is open and black,
    // the head has its rim and cap.
    for (const { age, seed } of shots) {
      const t = age - 0.012;
      if (t < 0 || t > 0.75) continue;
      const v = [mix(1.7, 2.1, lot(seed, 130)), mix(0.95, 1.25, lot(seed, 131)), mix(0.5, 0.95, lot(seed, 132))],
        p = eye([port[0] + v[0] * t, port[1] + v[1] * t - (GRAVITY * t * t) / 2, port[2] + v[2] * t]);
      if (p[2] < 0.08) continue;
      const spin = mix(17, 29, lot(seed, 133)) * t + 0.25,
        tilt = mix(-0.7, 0.7, lot(seed, 134)),
        pole = V.unit([Math.sin(tilt) * 0.5, Math.cos(tilt), -0.35]),
        turn = (q) =>
          V.add(
            V.add(V.mul(q, Math.cos(spin)), V.mul(V.cross(pole, q), Math.sin(spin))),
            V.mul(pole, V.dot(pole, q) * (1 - Math.cos(spin))),
          ),
        ax = turn([0, 0, 1]),
        u = V.unit(V.cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
        w = V.cross(ax, u),
        k = F / p[2],
        X = OX + k * p[0],
        Y = CY - k * p[1];
      if (X > W + 12 || Y > 150) continue;
      const cell = new Map(),
        dot = (q, n, s, s0) => {
          const x = Math.floor(X + q[0] * k),
            y = Math.floor(Y - q[1] * k),
            id = y * 1000 + x,
            was = cell.get(id);
          if (!was || q[2] < was[0])
            cell.set(id, [
              q[2],
              s ??
                held(
                  1,
                  7,
                  Math.round(
                    (s0 ? 1.4 : 2.7) +
                      4.3 * (-n[0] * 0.45 + n[1] * 0.85 - n[2] * 0.27) +
                      (age < 0.05 && !calm ? 1 : 0) +
                      (n[1] * 0.75 - n[0] * 0.45 - n[2] * 0.48 > 0.95 ? 1.6 : 0),
                  ),
                ),
              x,
              y,
            ]);
        };
      const LONG = shell ? 0.048 : 0.028,
        step = 0.42 / k;
      for (let s = 0; s <= LONG; s += step) {
        const e = s / LONG,
          r = shell
            ? e < 0.08
              ? 0.007
              : 0.006
            : e < 0.04
              ? 0.0032
              : e < 0.11
                ? 0.0027
                : e < 0.74
                  ? 0.0031
                  : e < 0.84
                    ? mix(0.0031, 0.0021, (e - 0.74) / 0.1)
                    : 0.0021;
        for (let a = 0; a < 6.283; a += step / 0.0055) {
          const n = V.add(V.mul(u, Math.cos(a)), V.mul(w, Math.sin(a)));
          dot(
            V.add(V.mul(ax, s - LONG / 2), V.mul(n, r)),
            n,
            e >= 0.04 && e < 0.11 ? 1 : undefined,
            e > 0.76 && e < 0.84,
          );
        }
      }
      for (const [s, r, m] of [
        [-LONG / 2, shell ? 0.007 : 0.0031, 0],
        [LONG / 2, shell ? 0.006 : 0.002, 1],
      ])
        for (let q = 0; q <= r; q += step * 0.8)
          for (let a = 0; a < 6.283; a += step / Math.max(q, 0.0008)) {
            const n = V.mul(ax, m ? 1 : -1);
            dot(
              V.add(V.add(V.mul(ax, s), V.mul(u, Math.cos(a) * q)), V.mul(w, Math.sin(a) * q)),
              n,
              m ? (q > 0.0015 ? 5 : 0) : q < 0.0011 ? 2 : undefined,
            );
          }
      for (const [, , x, y] of cell.values())
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          if (!cell.has((y + b) * 1000 + x + a) && past(x + a, y + b)) put(x + a, y + b, BRASS[0]);
      for (const [, s, x, y] of cell.values()) if (past(x, y)) put(x, y, shell && s > 1 ? HULL[s] : BRASS[s]);
    }
    return buffer;
  }
  globalThis.shoot = Object.assign(shoot, {
    SIDE,
    furrowPixels,
    thresherPixels,
    solsticePixels,
    sicklePixels,
    equinoxPixels,
    claret: claretSide,
    claretPixels,
    sanguinePixels,
    rougePixels,
    insurgentPixels,
    carminePixels,
  });
}
