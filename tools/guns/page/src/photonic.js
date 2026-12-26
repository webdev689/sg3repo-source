// One energy discharge for both the first-person view and the soldier sprite.
function crimsonDischarge({ ramp, mix, held, lot }) {
  // A single Claret discharge in both cameras. Native pixels, brightest band wins.
  // Ionised glass-red fringe, hot vermilion, white core. The first three bands
  // scatter through the air without covering what is behind them.
  const ION = ramp('000000 820824 d31136 fa1237 ff2636 ff473d ff7450 ffa06a ffdca3 fff7df ffffff');
  const opacity = [0, 55, 97, 150, 214, 255, 255, 255, 255, 255, 255];
  // Insurgent R5 exposures: peak heat, fragment reach and downward drift.
  // Eight 20 ms holds, then one 40 ms hold before the last sparks die.
  const SHELL = [
    [10, 0.58, 0],
    [9, 0.84, 0],
    [7, 1.03, 0],
    [5, 1.22, 0.02],
    [4, 1.36, 0.06],
    [4, 1.46, 0.1],
    [3, 1.54, 0.17],
    [3, 1.6, 0.24],
    [2, 1.64, 0.32],
  ];
  // Carmine's flash is locked to the first nine R5 recoil drawings. The
  // fourth drawing releases the collar, then its chips cool in the air.
  const PISTOL_MS = [0, 20, 40, 60, 80, 105, 130, 160, 190, 225];
  function photonic(
    shots,
    {
      x,
      y,
      dx,
      dy,
      size,
      barrel,
      ports,
      spin = 0,
      eye = 0,
      profile = 1,
      heavy = false,
      sniper = false,
      shotgun = false,
      concussion = false,
      pistol = false,
      quickdraw = false,
    },
    mark,
  ) {
    const reach = Math.hypot(dx, dy);
    if (reach) {
      dx /= reach;
      dy /= reach;
    } else {
      dx = 1;
      dy = 0;
      profile = 0;
    }
    // End-on, the ring is circular and the forward streak is foreshortened.
    const axial = eye ? 1 : held(0, 1, profile),
      cross = eye ? 0.88 : mix(1, 0.3, axial);
    const spot = (u, v) => [x + size * (dx * u - dy * v), y + size * (dy * u + dx * v)];
    // Tapered strokes with a sharp spine and a fringe. No Canvas antialiasing,
    // blur or frame blending. Thin marks keep at least a single-pixel core.
    function stroke([a, b], [c, d], r, s, h, k) {
      const u = c - a,
        v = d - b,
        den = u * u + v * v,
        pad = Math.max(r, s) + 1;
      const l = Math.floor(Math.min(a, c) - pad),
        t = Math.floor(Math.min(b, d) - pad);
      const m = Math.ceil(Math.max(a, c) + pad),
        n = Math.ceil(Math.max(b, d) + pad);
      for (let j = t; j < n; j++)
        for (let i = l; i < m; i++) {
          const f = den ? held(0, 1, ((i + 0.5 - a) * u + (j + 0.5 - b) * v) / den) : 0;
          const X = i + 0.5 - a - f * u,
            Y = j + 0.5 - b - f * v,
            w = mix(r, s, f);
          const q = X * X + Y * Y;
          if (q > w * w + 0.46) continue;
          const tone = Math.round(mix(h, k, f) * Math.min(1, 1.06 - (q - 0.24) / (w * w + 0.34)));
          if (tone > 0) mark(i, j, tone);
        }
    }
    // Carmine. A single bolt pulls two hot folds out of a short collar.
    // The collar opens at the sides and leaves separate red chips behind it.
    function pistolFlash(f, roll, brake, emit, fleck) {
      const heat = [10, 9, 7, 6, 5, 4, 3, 2, 1][f];
      const scale = quickdraw ? 0.76 : 1;
      const core = quickdraw ? 2 : 3;
      if (eye >= 2) {
        // In ADS the emitter is hidden. Only light caught between the back
        // notch and the front blade escapes. The notch follows the gun's kick.
        for (const sign of [-1, 1]) {
          const at = (a, b) => [x + sign * a, y - b];
          const reach = (brake ? 5.1 : 3.8) * scale * (0.91 + 0.17 * roll(8 + sign));
          if (f < core) {
            const lip = at(6.1, 2.4),
              middle = at(6.3 + reach * 0.4, 4.3);
            const end = at(6.6 + reach, (brake ? 4.8 : 6.2) + f);
            stroke(lip, middle, 2.75 - f * 0.55, 1.8 - f * 0.43, heat, heat - 1);
            stroke(middle, end, 1.8 - f * 0.43, 0.35, heat - 1, 4 - f);
            if (brake) stroke(lip, at(6 + reach * 1.45, 2), 1.74 - f * 0.41, 0.26, heat, 3 - f);
          }
          if (f < core + 2)
            for (let i = 0; i < 2; i++) {
              const j = 30 + sign + 5 * i;
              const p = at(6.2 + reach * roll(j) + 0.54 * f, 4.5 + roll(j + 1) * 2.2 + f * (1 + roll(j + 2)));
              fleck(p, -1.57 + sign * (brake ? 0.91 : 0.36), 1 + roll(j + 3) * 1.8, heat - 5, heat - 2);
            }
        }
        return;
      }
      const reach = scale * (brake ? 0.72 : 1);
      const head = (1.12 + 0.14 * roll(9) + 0.17 * f) * reach * axial;
      if (f < core) {
        // Hot bridge at the lip with a pointed, single incandescent head.
        const w = [0.245, 0.186, 0.097][f] * reach;
        const throat = spot(0, 0),
          bell = spot(0.25 * head, 0),
          nose = spot(head, 0);
        emit(throat, bell, w * 0.68, w, heat - 2, heat - 1);
        emit(bell, spot(1.11 * head, 0), w, 0.033, heat - 1, heat - 5);
        emit(throat, nose, w * 0.4, w * 0.34, heat - 1, heat);
        emit(spot(0.8 * head, 0), nose, w * 0.33, w * 0.48, heat - 1, heat);
        if (brake)
          for (const sign of [-1, 1])
            for (let i = 0; i < 2; i++) {
              // Twin Claret gaps, with a shorter flash at the back. Match the
              // foreshortened brake on an actor and the two projected FPS slots.
              const a = ports ? ports[i] : spot((i ? -0.32 : -0.12) * axial, 0);
              const width = size * scale * (i ? 0.75 : 1.08) * (1 - 0.15 * f) * (0.9 + 0.19 * roll(22 + i * 3 + sign));
              const drift = i ? 0.17 : -0.18;
              const u = eye ? sign * Math.cos(spin) - drift * Math.sin(spin) : -sign * dy - 0.19 * dx * axial;
              const v = eye ? sign * Math.sin(spin) + drift * Math.cos(spin) : sign * dx - 0.19 * dy * axial;
              const at = (t) => [a[0] + width * t * u, a[1] + width * t * v];
              emit(a, at(1), 0.164, 0.025, heat, heat - 6);
              emit(at(0.12), at(0.71), 0.089, 0.035, heat, heat - 2);
            }
      }
      if (f < core + 1) {
        // The two halves of the flash kink inward to meet at the hot tip.
        const r = reach * [0.39, 0.59, 0.72, 0.81][f];
        const hub = (0.25 + 0.11 * f) * axial * reach,
          skew = (roll(13) - 0.5) * 0.24;
        for (const sign of [-1, 1]) {
          const q = (a, b) => spot(hub + cross * a * r + skew * b * r, b * r * sign);
          const inner = q(-0.58, 0.16),
            ridge = q(-0.07, 1),
            front = q(0.77, 0.42);
          emit(inner, ridge, 0.021, 0.087, heat - 7, heat - 2);
          emit(ridge, front, 0.087, 0.029, heat - 2, heat - 6);
          if (f < core) {
            const seam = spot(0.32 * head, sign * r * 0.57);
            emit(spot(0.08 * head, 0), seam, 0.114, 0.066, heat - 1, heat - 2);
            emit(seam, spot(0.86 * head, 0), 0.066, 0.023, heat - 2, heat - 5);
          }
        }
      }
      const drift = [0, 0, 0, 0.01, 0.034, 0.07, 0.123, 0.205, 0.32][f];
      for (let n = 0; n < (quickdraw ? 7 : 10); n++) {
        const k = 72 + n * 5;
        if (f > 2 + Math.floor(roll(k) * (quickdraw ? 5 : 7))) continue;
        const angle = (n + roll(k + 1)) * ((Math.PI * 2) / (quickdraw ? 7 : 10));
        const a = Math.cos(angle) * cross + 0.35 * axial,
          b = Math.sin(angle);
        const r = scale * (0.52 + 0.27 * roll(k + 2)) * [0.9, 1.23, 1.48, 1.69, 1.89, 2.06, 2.2, 2.32, 2.41][f];
        const point = (t) => {
          const p = spot(0.21 * axial + t * a, t * b);
          p[1] += size * drift;
          return p;
        };
        const tip = Math.max(1, heat - 3 + Math.floor(roll(k + 3) * 2));
        emit(point(r - 0.13 - 0.1 * roll(k + 4)), point(r), 0.016, 0.042, Math.max(1, tip - 3), tip);
      }
    }
    // Insurgent. A dense white slug or eight distinct swept trails behind a
    // breaking pressure wave. The same shell is projected in both cameras.
    function shell(f, roll, brake, emit, fleck) {
      const [hot, distance, drop] = SHELL[f];
      const wide = concussion ? 1.22 : 1;
      if (eye >= 2) {
        // The receiver hides the muzzle. Keep the reflected light on either
        // side of the front post or along the bottom bevel of the sight.
        const iron = eye === 2,
          prism = eye === 4;
        // The iron blades expose just two columns at each side of the post.
        const foot = iron ? 5.8 : prism ? 8.8 : 3.1,
          rise = iron ? 3.8 : prism ? 12 : 3;
        for (const sign of [-1, 1]) {
          const at = (u, v) => [x + sign * (foot + u), y - rise - v];
          const width = (iron ? 1.1 : 6.8) * wide * (brake ? 1.27 : 1);
          if (f < 3) {
            const end = width * (0.88 + roll(7 + sign) * 0.2 + 0.15 * f);
            const lift = brake ? 1.8 : concussion ? 3.7 : 4.5;
            stroke(at(0, -2), at(end * 0.48, 1), 2.9 - f * 0.64, 1.86 - f * 0.44, hot, hot - 1);
            stroke(at(end * 0.48, 1), at(end, lift), 1.8 - f * 0.4, 0.48, hot - 1, 4 - f);
            if (brake) stroke(at(0, -1), at(end * 1.52, 0.45), 2.3 - f * 0.54, 0.38, hot, 4 - f);
          }
          // Each side catches four moving points from the Concussion shell.
          // The single slug leaves only a short red fringe over the sill.
          if (f < 5)
            for (let i = 0; i < (concussion ? 4 : 2); i++) {
              const k = 311 + sign + 6 * i,
                u = (i + 0.5 + roll(k) * 0.4) / (concussion ? 4 : 2);
              const v = 1.3 + roll(k + 1) * 3 + f * (1 + roll(k + 2) * 0.72);
              const p = at(u * width * (1.05 + 0.19 * f), v);
              fleck(
                p,
                -1.57 + sign * u * (brake ? 1.22 : 0.72),
                1.1 + roll(k + 3) * 1.5,
                hot - 3,
                concussion ? hot : hot - 2,
              );
            }
        }
        return;
      }
      const turn = (roll(2) - 0.5) * 0.25;
      const reach = (brake ? 0.72 : 1) * axial;
      const ring = (u, r, t) => spot(u * axial + r * cross * Math.cos(t), r * Math.sin(t));
      if (f < 4) {
        // Four curved fragments of the expanding wave. Foreshortening turns
        // the round end view into a pair of crescents from the side.
        const r = [0.47, 0.68, 0.86, 1.02][f] * wide * (brake ? 0.77 : 1);
        const u = 0.23 + f * 0.16;
        for (let i = 0; i < 4; i++) {
          const t = i * Math.PI * 0.5 + turn + roll(11 + i) * 0.17;
          const mid = ring(u, r, t + 0.53);
          emit(ring(u, r * 0.97, t), mid, 0.026, 0.073, 4 - f, hot - 2);
          emit(mid, ring(u, r, t + 1.14), 0.073, 0.019, hot - 2, 4 - f);
        }
      }
      if (f < 3) {
        const width = [0.32, 0.245, 0.133][f] * (brake ? 0.84 : 1);
        emit(spot(0, 0), spot(0.36 * reach, 0), width * 0.64, width, hot - 3, hot);
        if (!concussion) {
          // The slug's white nose pulls a broad, tapered tail out of the bore.
          const len = reach * (1.23 + 0.15 * f + 0.1 * roll(3));
          const nose = spot(len, 0);
          emit(spot(0.34 * reach, 0), nose, width, 0.117, hot - 1, hot - 2);
          emit(spot(0.15 * reach, 0), nose, width * 0.43, 0.082, hot - 1, hot);
          emit(nose, spot(len + 0.14 * reach, 0), 0.1, 0.024, hot, hot - 4);
        }
        if (brake)
          for (const sign of [-1, 1])
            for (let i = 0; i < 2; i++) {
              // Two baffle gaps per side. In FPS the origins are the exact
              // projected ports. On a soldier they line up with the short sprite.
              const a = ports ? ports[i] : spot((i ? -0.32 : -0.12) * axial, 0);
              const len = size * (i ? 0.78 : 1.18) * (1 - 0.11 * f) * (0.92 + 0.12 * roll(31 + 3 * i + sign));
              const u = eye ? sign : -dy * sign - 0.24 * dx * axial,
                v = eye ? (i ? 0.21 : -0.16) : dx * sign - 0.24 * dy * axial;
              const end = (t) => [a[0] + t * len * u, a[1] + t * len * v];
              emit(a, end(1), 0.21, 0.018, hot, 4 - f);
              emit(end(0.16), end(0.76), 0.086, 0.025, hot, hot - 1);
            }
      }
      if (concussion && f < 5) {
        // Stagger the eight directions by half a sector relative to their
        // reflections, keeping the rows separate in an edge-on view.
        for (let i = 0; i < 8; i++) {
          const n = 60 + 5 * i;
          const theta = ((i + 0.25) * Math.PI) / 4 + turn * (eye ? 1 : 0.32);
          const r = (0.73 + 0.22 * f) * (0.93 + 0.15 * roll(n)) * (brake ? 0.82 : 1);
          const u = (0.95 + 0.21 * f) * (0.94 + 0.17 * roll(n + 1)) * (brake ? 0.75 : 1);
          const point = (t) => ring(u * t, r * t, theta);
          const head = point(1),
            rim = 0.091 - 0.012 * f;
          emit(point([0.15, 0.39, 0.65, 0.8, 0.9][f]), head, rim, 0.045, Math.max(1, hot - 5), hot - 1);
          emit(point(0.94), head, rim, rim, hot - 1, hot);
        }
      }
      // Red fragments drift outward and cool in held steps after the pulse.
      for (let i = 0; i < 12; i++) {
        const n = 150 + i * 5;
        if (f > 3 + Math.floor(roll(n) * 6)) continue;
        const theta = ((i + roll(n + 1)) * Math.PI) / 6;
        const radius = distance * (0.78 + 0.45 * roll(n + 2)) * wide;
        const point = (t) => {
          const p = ring(0.17 + t * (0.21 + roll(n + 3) * 0.43), t, theta);
          p[1] += size * drop;
          return p;
        };
        emit(
          point(radius - (0.09 + roll(n + 4) * 0.16)),
          point(radius),
          0.018,
          0.041,
          Math.max(1, hot - 5),
          Math.max(1, hot - 2),
        );
      }
    }
    for (const { age, seed } of shots) {
      if (age < 0 || age >= 0.25) continue;
      // Fast discharge and breakup on the simulation clock. After the pressure
      // wave passes, the airborne fragments are held for four ticks at a time.
      const tick = pistol
        ? PISTOL_MS.findLastIndex((t) => age * 1000 + 1e-7 >= t)
        : Math.floor(age * (shotgun ? 50 : 60) + 1e-7);
      if ((shotgun && tick >= 10) || (pistol && tick >= (quickdraw ? 7 : 9))) continue;
      const f = shotgun ? Math.min(8, tick) : tick < 4 ? tick : 3 + (tick >> 2),
        roll = (n) => lot(seed, n);
      const brake = barrel === 2;
      if (barrel === 1) {
        // Recessed aperture. Only the little red pinpoint at the lip escapes.
        if (eye >= 2 || tick > 1) continue;
        stroke(spot(eye ? 0.12 : 0, 0), spot(eye ? 0.31 : 0.08 * axial, 0), 1, 0.55, tick ? 2 : 3, tick ? 1 : 3);
        continue;
      }
      const emit = (a, b, r, s, h, k) => stroke(a, b, Math.max(0.35, r * size), Math.max(0.28, s * size), h, k);
      const fleck = (point, angle, len, tone, tip) => {
        const end = [point[0] + Math.cos(angle) * len, point[1] + Math.sin(angle) * len];
        stroke(point, end, 0.56, 0.4, tone, tip);
      };
      if (pistol) {
        pistolFlash(tick, roll, brake, emit, fleck);
        continue;
      }
      if (shotgun) {
        shell(f, roll, brake, emit, fleck);
        continue;
      }
      if (eye >= 2) {
        // Viewed through the sights, the projected exit sits at the sill. The
        // two edges of the wave fold up from below, clear of the aiming mark.
        const iron = eye === 2,
          prism = eye === 4;
        for (const sign of [-1, 1]) {
          const end = (u, v) => [x + sign * u, y - v];
          if (iron) {
            // The iron post has a five-pixel slot on either side. Keep the
            // centre post entirely dark, including when recoil moves the sight.
            const edge = 6.3 + roll(77 + sign) * 0.8;
            if (f < 3) {
              stroke(
                end(edge, -2),
                end(9 + roll(18 + sign), brake ? 1 : 4 + roll(22 + sign) * 2),
                2.7 - f * 0.55,
                0.48,
                10 - f * 2,
                4 - f,
              );
              stroke(end(5, -1), end(9.5, brake ? -0.5 : 1.5), 1.1, 0.75, 8 - f * 2, 5 - f);
            }
            if (f < 5)
              for (let i = 0; i < 2; i++) {
                const n = 102 + i * 7 + sign;
                const off = 6.8 + roll(n) * 2 + 0.2 * f;
                const up = 2 + roll(n + 1) * 3 + f * (0.9 + 0.9 * roll(n + 2));
                fleck(end(off, up), -1.56 + sign * 0.27, 1.2, Math.max(1, 5 - f), 7 - f);
              }
            continue;
          }
          // Cinder exposes only a few pixels over the sill. Garnet catches
          // a second reflection in each lower bevel, outside its range marks.
          const throat = prism ? 8.2 : 1.7 + roll(29 + sign) * 2,
            rise = prism ? 12 : 3.25;
          const fan = (brake ? 1.34 : 1) * (sniper ? 1.35 : heavy ? 1.18 : 1);
          // The lower glass picks up the curved reflection of the muzzle crown.
          if (sniper && f < 3) {
            const w = prism ? 29 : 19,
              b = prism ? 35 : 23;
            for (let i = 1; i < 5; i++) {
              const a = 0.24 + i * 0.16,
                c = a + 0.14;
              stroke(
                end(w * Math.sin(a), b - w * Math.cos(a) + 2 * f),
                end(w * Math.sin(c), b - w * Math.cos(c) + 2 * f),
                1.4 - 0.31 * f,
                0.93 - 0.23 * f,
                7 - f * 2,
                3 - f,
              );
            }
          }
          if (f <= 2) {
            const reach = (3 + 4 * roll(18 + sign) + f * 1.6) * fan;
            const lift = rise + roll(35 + sign) * 2;
            const a = end(throat, rise - 3),
              b = end(throat + reach * 0.6, lift - 1);
            stroke(a, b, [2.9, 2.1, 1.4][f], 1.28, [10, 8, 5][f], 6 - f);
            stroke(b, end(throat + reach, lift + 1.4), 1.28, 0.48, 6 - f, 3 - f);
            if (f < 2) {
              stroke(
                end(throat - 1, rise - 2),
                end(throat + reach * 1.67, rise + (brake ? -1 : 1)),
                1.9,
                0.38,
                8 - f,
                2,
              );
              if (!prism) stroke(end(0, -0.5), end(throat + 1, 2), 2.6, 1.2, 9 - f, 6 - f);
            }
          }
          if (f < 5)
            for (let i = 0; i < 3; i++) {
              const n = 80 + i * 7 + sign;
              const off = throat + roll(n) * 6 + (f + 1) * (1 + roll(n + 1)) * fan;
              const up = rise + roll(n + 2) * 3 + f * (0.9 + 0.55 * roll(n + 3));
              fleck(
                end(off, up),
                sign > 0 ? -0.64 : 3.78,
                1 + roll(n + 4) * 1.4,
                Math.max(1, 5 - f),
                Math.max(1, 8 - 2 * f),
              );
            }
        }
        continue;
      }
      const side = !eye,
        level = f < 3 ? [10, 9, 6][f] : 0;
      const e = (brake ? 0.8 : 1) * (heavy ? 1.09 : 1);
      const bend = (roll(3) - 0.5) * 0.25;
      if (level) {
        // A compressed sheet of light just ahead of the barrel, seen end-on
        // in first person, edge-on in the soldier camera.
        const r = [0.46, 0.67, 0.83][f] * e;
        const hub = (0.25 + 0.13 * f) * axial;
        const ring = (a, w = r) => spot(hub + Math.cos(a) * w * cross, Math.sin(a) * w);
        for (let i = 0; i < 6; i++) {
          const angle = (i * Math.PI) / 3 + bend;
          const start = angle + 0.09 + roll(13 + i) * 0.17;
          const stop = angle + 0.72 + roll(22 + i) * 0.22;
          if (f < 2 || roll(61 + i) > 0.34) {
            const mid = ring((start + stop) * 0.5);
            emit(ring(start), mid, 0.029, 0.06, 3 - f, 7 - f * 2);
            emit(mid, ring(stop), 0.06, 0.02, 7 - f * 2, 3 - f);
          }
          if (!brake && f < 2) {
            const out = (i % 3 === 1 ? 0.92 : 0.62) * (0.82 + roll(47 + i) * 0.35);
            emit(ring(angle, 0.06), ring(angle, out), 0.095 - 0.02 * f, 0.018, level - 1, 3 - f);
          }
        }
        if (brake) {
          // Twin opposed slots on each side, with the rear jet slightly shorter.
          for (const sign of [-1, 1])
            for (let i = 0; i < 2; i++) {
              const a = ports ? ports[i] : spot((i ? -0.31 : -0.13) * axial, 0);
              const len = (i ? 0.73 : 1) * size * (0.82 + 0.24 * roll(19 + i + sign)) * (f === 2 ? 0.68 : 1);
              const drift = side ? -0.25 * axial : i ? 0.24 : -0.17;
              const X = side ? dx * drift - sign * dy : sign,
                Y = side ? dy * drift + sign * dx : drift;
              const at = (t) => [a[0] + len * X * t, a[1] + len * Y * t];
              emit(at(0), at(1), 0.208, 0.012, level, 4 - f);
              emit(at(0.1), at(0.73), 0.085, 0.018, level, level - 2);
            }
        }
        // A pair of collapsing light trails rides the pressure ring. Use the
        // projected length of the bore, so a foreshortened muzzle stays round.
        if (heavy) {
          for (const sign of [-1, 1]) {
            const h = (0.21 + roll(9 + sign) * 0.06) * sign * e;
            const reach = (brake ? 0.71 : 1.22) * axial;
            emit(spot(0.07 * axial, h * 0.61), spot(reach * 0.65, h), 0.071, 0.04, level - 1, 7 - f);
            emit(spot(reach * 0.65, h), spot(reach + 0.11 * f * axial, h * 0.52), 0.044, 0.012, 7 - f, 3 - f);
          }
          emit(spot(0.1 * axial, 0), spot((brake ? 1.12 : 1.61) * axial, 0), 0.13, 0.01, level, 5 - f);
        }
        // A narrow photonic lance with a second broken wave just beyond
        // the bright root. A foreshortened side view still shows two arcs.
        if (sniper) {
          const reach = (brake ? 1.1 : 1.61) * axial;
          const shaft = (0.26 + 0.12 * f) * axial;
          emit(spot(0.03 * axial, 0), spot(reach, 0), 0.18, 0.035, level, 6 - f);
          emit(spot(0.01 * axial, 0), spot(reach * 0.8, 0), 0.088, 0.017, level, level - 1);
          for (const sign of [-1, 1]) {
            const radius = (0.32 + 0.21 * f) * e;
            const q = (t) => spot(shaft + 0.39 * axial + 0.16 * Math.cos(t) * cross, sign * radius * Math.sin(t));
            emit(q(0.39), q(1.55), 0.053, 0.074, 5 - f, level - 1);
            emit(q(1.55), q(2.71), 0.074, 0.022, level - 1, 3 - f);
            if (!brake && f < 2)
              emit(
                spot(0.22 * axial, 0),
                spot(0.34 * axial, sign * (1.06 + 0.07 * roll(3 + sign))),
                0.058,
                0.01,
                level - 1,
                3 - f,
              );
          }
        }
        const core = spot(0.27 * axial, 0),
          length = (0.98 + 0.09 * roll(2)) * (brake ? 0.89 : 1) * axial;
        const width = e * [0.32, 0.235, 0.105][f];
        emit(spot(0.01 * axial, 0), core, width * 0.6, width, level - 3, level);
        emit(core, spot(length, 0), width, 0.022, level, 4 - f);
        emit(spot(0.12 * axial, 0), spot(0.77 * length, 0), width * 0.48, 0.028, level, level - 1);
      }
      // Brief detached red-hot grains. Each has its own exit angle, speed
      // and lifetime, fixed by the shot's seed across all exposures.
      for (let i = 0; i < 11; i++) {
        const n = 100 + i * 6;
        if (f > 2 + Math.floor(roll(n) * 5)) continue;
        const theta = ((i + roll(n + 1)) * Math.PI * 2) / 11;
        const a = Math.cos(theta) * (side ? mix(0.97, 0.44, axial) : 0.97),
          b = Math.sin(theta);
        const d = (0.45 + roll(n + 2) * 0.48) * [0.94, 1.24, 1.51, 1.68, 1.93, 2.13, 2.26][f];
        const dot = (t) => {
          const p = spot(0.28 * axial + t * (a + 0.21 * axial), t * b);
          p[1] += size * [0, 0, 0, 0, 0.02, 0.06, 0.17][f];
          return p;
        };
        emit(
          dot(d - (0.09 + 0.19 * roll(n + 3)) * (f > 2 ? 0.47 : 1)),
          dot(d),
          0.021,
          0.041,
          Math.max(1, 5 - f),
          Math.max(1, Math.round(6.5 + roll(n + 4) * 3.5 - 1.02 * f)),
        );
      }
    }
  }

  return { ION, opacity, photonic };
}
