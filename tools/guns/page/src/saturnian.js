// Furrow opens a thin jade collar. Thresher discharges from one emitter,
// with a broader white face and a pair of swept vanes that break away.
// Solstice pinches the two rail tips into a white line, then sheds two arcs.
// Sickle opens a short fan from the upper emitter. Its lower jaw stays dark.
// Equinox throws a broken crescent from its lower barrel as both wrists lift.
function saturnianDischarge({ ramp, lot, held, spritePixels, nozzle, OX, CY, put }) {
  const jade = ramp('000000 0d8068 14bc79 2cee86 68ffac b9ffd7 f3fff6 ffffff');
  const density = [0, 144, 218, 255, 255, 255, 255, 255];

  function pulse(shots, options, mark) {
    const { x, y, size, barrel, profile = 1, ports, rails, eye, kick = [0, 0] } = options;
    const { heavy, impact, sniper, powered = true, shotgun, concussion, pistol, quickdraw, arc } = options;
    let { dx, dy } = options;
    if (barrel === 1) return;
    let charge = 1;
    if (pistol && quickdraw) charge = 0.76;
    else if (sniper) charge = powered ? 1.1 : 0.87;
    else if (heavy) charge = impact ? 1.23 : 1.12;
    const len = Math.hypot(dx, dy);
    const axial = len ? held(0, 1, profile) : 0;
    dx = len ? dx / len : 1;
    dy = len ? dy / len : 0;
    const along = (u, v) => [x + size * (u * dx - v * dy), y + size * (u * dy + v * dx)];
    // Walk short, stepped edges on the native grid. The shared sprite
    // compositor keeps the hottest band where two edges meet.
    function line([a, b], [c, d], start, end) {
      const n = Math.ceil(Math.max(Math.abs(c - a), Math.abs(d - b)) * 1.5) || 1;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        mark(Math.floor(a + (c - a) * t), Math.floor(b + (d - b) * t), Math.round(start + (end - start) * t));
      }
    }
    for (const { age, seed } of shots) {
      if (age < 0 || age >= 0.1) continue;
      const f = Math.floor(age * 50 + 1e-7);
      if (f >= 5) continue;
      const roll = (i) => lot(seed, i);
      const brake = barrel === 2;
      const flare = (0.89 + 0.22 * roll(0)) * (brake ? 0.75 : 1) * charge;
      const peak = f ? 5 : 7;
      if (eye >= 2) {
        // The barrel is behind the post or below the glass. Only two small
        // lobes of the pulse are visible at the lower lip of the sight.
        if (f > 1) continue;
        for (const s of [-1, 1]) {
          if (arc) {
            // The emitter is hidden behind the slide. Let the tips of the
            // crescent clear the cheeks of the moving notch on each side.
            const side = (u, v) => [x + s * u * arc.a + v * arc.b, y + s * u * arc.b - v * arc.a];
            const reach = (brake ? 6.8 : 5.4) * charge + 1.8 * roll(7 + s);
            const lip = side(6, 1.6);
            const mid = side(7 + reach * 0.53, 3 + roll(11 + s));
            const end = side(7 + reach, 6.3 + 1.8 * roll(14 + s) - f);
            line(lip, mid, peak - 1, peak);
            line(mid, end, peak, 1);
            if (!quickdraw && !f) line(mid, side(7 + reach * 0.81, 6.1), peak - 1, 3);
            continue;
          }
          // Follow the lower rim of both round lenses as the sight kicks.
          const radius = y - kick[1] - CY - 1;
          const side = (u, v) => {
            const curve = eye === 4 ? 1 + radius - Math.sqrt(Math.max(0, radius * radius - u * u)) : 0;
            return [x + s * u, y - curve - v];
          };
          const root = (eye === 2 ? 4 : eye === 3 ? 2 : 7) + f;
          if (shotgun) {
            // Only a broken fan catches the sill. Keep the open post and
            // the lower marks in the Meridian clear on both exposures.
            const reach = (concussion ? 6.7 : 4.7) + (brake ? 1 : 0) + roll(s + 6);
            const rise = 2.7 + roll(s + 9) - f;
            const foot = side(root + 0.35, 0.45);
            const bend = side(root + 0.35 * reach, rise * 0.46);
            line(foot, bend, peak, peak);
            line(bend, side(root + reach, 0.7), peak - 1, 1);
            const count = concussion ? 4 : 2;
            for (let i = 0; i < count; i++) {
              const u = (i + 0.4) / count;
              line(bend, side(root + reach * u, rise + roll(12 + i + s) * 0.62), peak - 1, 2);
            }
            continue;
          }
          if (sniper) {
            // The two rails release together. Vary the spread per shot,
            // keeping the two fine hooks mirrored below the stadia.
            const reach = (brake ? 6 : 4.8) * charge + 2.6 * roll(2);
            const rise = 2.2 + 1.35 * roll(3) - f;
            const bend = side(root + reach * 0.37, rise);
            line(side(root + 0.25, 0.5), bend, peak, peak - 1);
            line(bend, side(root + reach, rise - 0.8), peak - 2, 1);
            if (!f) line(side(root + 1.3, 0.4), side(root + reach * 0.77, 0.8), 4, 2);
            continue;
          }
          const width = (brake ? 6 : 4) * charge + 2 * roll(s + 4);
          const rise = (brake ? 1.5 : 2) + roll(s + 7) * 2 - f;
          const corner = side(root + width * 0.52, rise);
          line(side(root, 0.28), corner, peak, peak - 2);
          line(corner, side(root + width, rise + roll(s + 11) - 1), peak - 2, 1);
          line(side(root + 1, 0), side(root + width, 1), peak - 1, 2);
          if (heavy) {
            const heel = side(root + width * 0.65, 0.4);
            line(corner, heel, peak - 1, peak);
            line(heel, side(root + width + 1, rise), peak, 2);
          }
        }
        continue;
      }
      // Foreshorten the collar as the soldier turns broadside. The same
      // projected bore places its centre, the hot face and both fragments.
      const cross = Math.sqrt(1 - 0.94 * axial * axial);
      const hub = axial * (f ? 0.32 : 0.24);
      if (f < 2) {
        const width = flare * (f ? 0.14 : 0.21) * (sniper ? 0.48 : 1);
        const nose = axial * flare * (f ? 0.39 : 0.64) * (sniper ? 1.32 : 1);
        const lip = along(0, 0);
        const face = width * cross * 0.72;
        const head = along(nose + face, 0);
        const blink = along(hub, 0);
        for (const s of [-1, 1]) {
          const ridge = along(hub, s * width);
          line(along(-face, 0), ridge, peak - 2, 3);
          line(ridge, head, 3, 2);
          line(blink, ridge, peak, 4);
          line(along(0, s * width * 0.36), head, peak, 3);
          const r = flare * (f ? 0.61 : 0.47) * (0.86 + 0.25 * roll(12 + s));
          const c = along(hub, s * r);
          if (pistol) {
            // The two ends of the ring curl forward and separate as it
            // opens. Quickdraw spends less energy on the trailing edge.
            const joint = along(hub - cross * r * 0.64, s * r * 0.71);
            const tip = along(hub + r * (f ? 0.87 : 0.52), s * r * 0.84);
            line(ridge, joint, peak, peak - 1);
            line(joint, c, peak - 1, 4);
            line(c, tip, 4, 1);
            if (!quickdraw && !f) line(blink, joint, peak, 3);
          } else if (shotgun) {
            // One connected white nose on Rifled. Concussion splits the
            // same pressure front into four short teeth to either side.
            const span = flare * (concussion ? 0.67 : 0.46) * (f ? 1.13 : 1);
            const count = concussion ? 4 : 2;
            for (let i = 0; i < count; i++) {
              const u = (i + 0.6) / count;
              const reach = (1 - u * u * 0.63) * (0.84 + 0.23 * roll(42 + 4 * i + s));
              const end = along(hub + span * reach * (axial + 0.24 * cross), s * span * u);
              const root = along(hub + 0.09 * f * axial, s * u * width);
              line(root, end, i ? peak - 1 : peak, 2);
            }
            if (!concussion) line(ridge, head, peak, peak - 1);
          } else if (sniper) {
            // Foreshorten the split along the projected bore. The second
            // exposure peels the arcs forward and away from the core.
            const span = flare * (f ? 0.78 : 0.65);
            const bend = along(hub + span * (f ? 0.44 : 0.18), s * span * 0.53);
            const end = along(hub - cross * span * (f ? 0.1 : 0.45), s * span);
            line(ridge, bend, peak, 4);
            line(bend, end, 4, 1);
            if (!f) line(rails ? rails[s < 0 ? 0 : 1] : along(0, s * span * 0.46), ridge, 3, 6);
          } else if (heavy) {
            // The contact edge is square to the bore. The outer points
            // sweep back on the first hold and peel forward on the second.
            const lip = along(hub - cross * r * (f ? 0.32 : 0.78), s * r * 0.91);
            const elbow = along(hub + cross * r * (f ? 0.89 : 0.38), s * r * 0.66);
            line(lip, elbow, 1, peak - 1);
            line(c, elbow, 3, peak - 1);
            line(elbow, f ? along(hub + cross * r, s * r * 0.48) : ridge, peak - 1, f ? 1 : peak);
            if (!f) line(ridge, along(hub - face, -s * width * 0.3), 5, peak);
          } else {
            const kink = along(hub + cross * r * 0.8, s * r * 0.59);
            line(along(hub - cross * r * 0.51, s * r * 0.83), c, 1, peak - 2);
            line(c, kink, peak - 2, 2);
            if (!f) line(kink, along(hub + cross * r, s * r * 0.19), 3, 1);
          }
          if (brake) {
            for (let i = 0; i < 2; i++) {
              const gap = i ? 0.34 : 0.14;
              const start = ports ? ports[i][s < 0 ? 0 : 1] : along(-gap * axial, 0);
              const reach = size * (i ? 0.5 : 0.69) * (0.88 + 0.22 * roll(20 + i * 3 + s)) * (f ? 0.66 : 1);
              const end = ports
                ? [start[0] + s * reach, start[1] + (i ? 0.15 : -0.22) * reach]
                : along(-(gap + 0.1) * axial, (s * reach) / size);
              line(start, end, peak, 2);
              line([start[0], start[1] + 1], end, peak - 2, 1);
            }
          }
        }
        line(lip, blink, peak, peak);
        line(blink, head, peak, 3);
      }
      if (f === 0) continue;
      for (const s of [-1, 1]) {
        // Once released the flecks are independent of the receiver's kick.
        const u = 0.3 * axial + (0.33 + 0.12 * f) * cross * roll(32 + s);
        const v = s * (0.57 + f * 0.13) * (0.75 + roll(35 + s) * 0.42);
        const [a, b] = along(u, v);
        mark(Math.floor(a - kick[0]), Math.floor(b - kick[1]), 5 - f);
      }
    }
  }

  function furrowPixels(shots, options, pixel) {
    spritePixels(pulse, jade, density, shots, options, pixel);
  }

  function thresherPixels(shots, options, pixel) {
    spritePixels(pulse, jade, density, shots, { ...options, heavy: true }, pixel);
  }

  function solsticePixels(shots, options, pixel) {
    spritePixels(pulse, jade, density, shots, { ...options, sniper: true }, pixel);
  }

  function sicklePixels(shots, options, pixel) {
    spritePixels(pulse, jade, density, shots, { ...options, shotgun: true }, pixel);
  }

  function equinoxPixels(shots, options, pixel) {
    spritePixels(pulse, jade, density, shots, { ...options, pistol: true }, pixel);
  }

  const emitters = {
    furrow: furrowPixels,
    thresher: thresherPixels,
    solstice: solsticePixels,
    sickle: sicklePixels,
    equinox: equinoxPixels,
  };
  function saturnianShot(shots, options) {
    const { at, tip, fire, aimed, marked, kick = [0, 0], id } = options;
    if (fire === 'none') return;
    const pistol = id === 'equinox';
    const cel = pistol ? carmineCel(1000 * shots.at(-1).age + 1e-6) : 0;
    const arc = pistol && aimed ? CARMINE_KICK.arcs[1][cel] : null;
    let project = nozzle(at, kick);
    const [x, y] = project(tip);
    // The range supplies the rounded muzzle displacement. Turn the bore
    // and the brake ports with the kicked model about that precise pixel.
    if (pistol && !aimed) {
      const pose = handgunStand(JUMPS[CARMINE_JUMP[cel]] || 0, at);
      const [u, v] = nozzle(pose, [0, 0])(tip);
      project = nozzle(pose, [x - u, y - v]);
    }
    const [a, b] = project(tip + 0.8);
    const eye = aimed ? (marked ? 4 : aimed === 1.4 ? 2 : 3) : 1;
    const barrel = fire === 'sides' ? 2 : 0;
    const ports = barrel ? [0.108, 0.254].map((gap) => [-1, 1].map((s) => project(tip - gap, s * 0.0285))) : null;
    // The open guide blades end at the same depth as the muzzle. The brake
    // discharges through its own side ports farther along the bore.
    const rails = id === 'solstice' && !barrel && !aimed ? [-1, 1].map((s) => project(tip, 0, s * 0.033)) : null;
    // The mounted brake moves the exit farther from the camera. Project
    // the collar width and its span down the bore from the same exit.
    const size = 2 * Math.abs(project(tip, pistol ? 0.036 : 0.045)[0] - x);
    const profile = Math.hypot(a - x, b - y) / size;
    const view = { ...options, x, y, dx: a - x, dy: b - y, size, barrel, eye, ports, rails, kick, profile, arc };
    const pixels = emitters[id] || furrowPixels;
    pixels(shots, view, (i, j, r, g, b, alpha) => {
      const X = i + 0.5 - OX,
        Y = j + 0.5 - (arc ? CARMINE_MARK[1] : CY);
      const u = X - (arc ? arc.x - CARMINE_MARK[0] : kick[0]),
        v = arc ? j + 0.5 - arc.y : Y - kick[1];
      const clear = arc ? 35 * (arc.a * arc.a + arc.b * arc.b) : eye > 2 ? 100 : 30;
      if (X * X + Y * Y < 30 || u * u + v * v < clear) return;
      if (aimed && marked && Math.abs(u) < 7) return;
      put(i, j, [r, g, b], alpha);
    });
  }
  return { furrowPixels, thresherPixels, solsticePixels, sicklePixels, equinoxPixels, saturnianShot };
}
