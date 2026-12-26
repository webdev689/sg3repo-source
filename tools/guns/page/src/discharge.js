// Shared native-pixel flashes and first-person projection for the
// pressure and photonic guns. The shell and case renderer stays in shot.js.
function dischargeViews({ ramp, mix, held, lot, W, SIDE, OX, put }) {
  const { ION, opacity, photonic } = crimsonDischarge({ ramp, mix, held, lot });
  const { fluid, blue, density, hydraulic } = jovianDischarge({ ramp, mix, held, lot });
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
  function horizonPixels(shots, options, pixel) {
    spritePixels(hydraulic, fluid, density, shots, options, pixel);
  }
  function firmamentPixels(shots, options, pixel) {
    horizonPixels(shots, { ...options, heavy: true }, pixel);
  }
  function wardenPixels(shots, options, pixel) {
    horizonPixels(shots, { ...options, shotgun: true }, pixel);
  }
  function oraclePixels(shots, options, pixel) {
    spritePixels(hydraulic, blue, density, shots, { ...options, sniper: true }, pixel);
  }
  function undertowPixels(shots, options, pixel) {
    spritePixels(hydraulic, blue, density, shots, { size: 15, ...options, pistol: true }, pixel);
  }
  const jovian = {
    horizon: horizonPixels,
    firmament: firmamentPixels,
    oracle: oraclePixels,
    warden: wardenPixels,
    undertow: undertowPixels,
  };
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
  const { saturnianShot, ...jade } = saturnianDischarge({ ramp, lot, held, spritePixels, nozzle, OX, CY, put });
  // Bind the brake ports and direction to the same wrist as the barrel.
  // The range supplies its own whole-pixel kick for the projected tip.
  function muzzleView(shots, at, tip, aimed, kick, pistol) {
    const project = nozzle(at, kick);
    const [x, y] = project(tip);
    if (!pistol) return { x, y, along: project, spin: 0 };
    const cel = carmineCel(shots.at(-1).age * 1000 + 0.000001);
    const base = [x - SIDE - kick[0], y - kick[1]];
    const profile = carmineProfile(at, tip);
    const arc = profile.arcs[aimed ? 1 : 0][cel],
      spin = Math.atan2(arc.b, arc.a);
    const origin = profile.project(profile, cel, base, !!aimed);
    const along = (depth, lateral) => {
      const p = project(depth, lateral);
      const q = profile.project(profile, cel, [p[0] - SIDE - kick[0], p[1] - kick[1]], !!aimed);
      return [x + q[0] - origin[0], y + q[1] - origin[1]];
    };
    return { x, y, along, spin, arc };
  }
  function jovianShot(
    shots,
    { at, tip, fire, aimed, marked, kick = [0, 0], id, aggressive, concussion, tempered, parallax, quickdraw },
  ) {
    const pistol = id === 'undertow';
    const { x, y, along: project, spin, arc } = muzzleView(shots, at, tip, aimed, kick, pistol);
    const [a, b] = project(tip + 0.8);
    const eye = aimed ? (marked ? 4 : aimed === 1.4 ? 2 : 3) : 1;
    const barrel = fire === 'sides' ? 2 : fire === 'none' ? 1 : 0;
    // Both pairs of side vents open independently along the Jovian brake.
    const ports = barrel === 2 ? [0.078, 0.174].map((gap) => [-1, 1].map((s) => project(tip - gap, s * 0.032))) : null;
    const view = {
      x,
      y,
      dx: a - x,
      dy: b - y,
      eye,
      barrel,
      ports,
      kick,
      aggressive,
      concussion,
      tempered,
      quickdraw,
      spin,
    };
    jovian[id](shots, view, (i, j, r, g, b, alpha) => {
      const holo = pistol && aimed;
      const X = i + 0.5 - OX,
        Y = j + 0.5 - (holo ? CARMINE_MARK[1] : CY),
        u = X - (holo ? arc.x - CARMINE_MARK[0] : kick[0]),
        v = Y - (holo ? arc.y - CARMINE_MARK[1] : kick[1]);
      if (holo && (Math.abs(u) < 5 || u * u + v * v < 44 * (arc.a * arc.a + arc.b * arc.b))) return;
      if (X * X + Y * Y < 30 || u * u + v * v < (eye >= 3 ? 100 : 30)) return;
      if ((id === 'warden' || id === 'oracle') && eye === 2 && Math.abs(u) < 5) return;
      if (aimed && marked) {
        // Both reticles follow the recoil hold. Sounder has a centre
        // ladder. Parallax shows the muzzle between split lower marks.
        const lateral = Math.abs(u);
        if (parallax) {
          if (u * u + v * v > 37.5 ** 2 || Math.abs(v) < 5 || (v < 18 && lateral < 10)) return;
          if (lateral >= 7 && lateral < 18 && (Math.abs(v - 22.5) < 2 || Math.abs(v - 29.5) < 2)) return;
        } else if (lateral < 7 || (lateral < 27 && Math.abs(v) < 4)) return;
      }
      put(i, j, [r, g, b], alpha);
    });
  }
  function claretShot(
    shots,
    { heavy, sniper, shotgun, concussion, pistol, quickdraw, at, tip, fire, aimed, marked, kick },
  ) {
    const { x, y, along, spin, arc } = muzzleView(shots, at, tip, aimed, kick, pistol);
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
  return {
    jovian,
    jovianShot,
    saturnianShot,
    claretShot,
    pixels: {
      horizonPixels,
      firmamentPixels,
      oraclePixels,
      wardenPixels,
      undertowPixels,
      ...jade,
      claret: claretSide,
      claretPixels,
      sanguinePixels,
      rougePixels,
      insurgentPixels,
      carminePixels,
    },
  };
}
