// Subtracting consecutive shot times can put a frame a fraction of a
// nanosecond before a cut. Sample the fluid and receiver on the same edge.
const pressureTime = (seconds) => seconds * 1000 + 1e-6;
// The white throat closes on the second hold. Horizon opens into twin jets.
// Firmament expels a thicker column wrapped in a breaking sleeve of fluid.
function jovianDischarge({ ramp, mix, held, lot }) {
  const fluid = ramp('000000 5191d6 9ccdec 334bb5 4c8bef 99e6ff efffff eb6713 ff8c20 ffb54e fff093 fffff2');
  // Oracle and Undertow burn blue in shotProjection.ts. Both flashes shed
  // the same cool droplets as the other Jovian pressure weapons.
  const blue = [...fluid.slice(0, 7), ...ramp('2454c8 317af0 4aa8ff a4e6ff f8ffff')];
  const density = [0, 48, 93, 139, 204, 240, 255, 255, 255, 255, 255, 255];
  function hydraulic(
    shots,
    {
      x,
      y,
      dx,
      dy,
      size,
      barrel,
      ports,
      eye = 0,
      profile = 1,
      kick = [0, 0],
      heavy,
      aggressive,
      shotgun,
      concussion,
      sniper,
      tempered,
      pistol,
      quickdraw,
      spin = 0,
    },
    mark,
  ) {
    const clock = pistol
      ? CARMINE_MS
      : sniper
        ? ORACLE_KICK.ms
        : shotgun
          ? WARDEN_KICK.ms
          : heavy
            ? FIRMAMENT_KICK.ms
            : HORIZON_KICK.ms;
    const fast = heavy && aggressive;
    const length = Math.hypot(dx, dy);
    const axial = length ? held(0, 1, profile) : 0;
    dx = length ? dx / length : 1;
    dy = length ? dy / length : 0;
    const quiet = barrel === 1;
    // Facing down the bore the twin plumes part around the lens. In profile
    // the stream contracts along the projected barrel as it turns end-on.
    const spread = [0.5, 0.69, 0.67, 0.88, 1.05][eye];
    const lift = [1, 0.86, 0.65, 0.92, 1.26][eye];
    const spot = (u, v) => [x + size * (dx * u - dy * v), y + size * (dy * u + dx * v)];
    // Deposit tapered strokes in native pixels, with a hot spine and a
    // coloured skin. Overlap keeps the brighter band at each pixel.
    function jet([a, b], [c, d], width, peak) {
      const steps = Math.ceil(Math.hypot(c - a, d - b) * 1.5) || 1;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps,
          X = mix(a, c, f),
          Y = mix(b, d, f),
          radius = size * width * (1 - f) + 0.62;
        for (let j = Math.floor(Y - radius); j <= Y + radius; j++)
          for (let k = Math.floor(X - radius); k <= X + radius; k++) {
            const q = ((k + 0.5 - X) ** 2 + (j + 0.5 - Y) ** 2) / (radius * radius);
            if (q <= 1) mark(k, j, Math.max(7, Math.round(peak - 4 * q - 2 * f)));
          }
      }
    }
    for (const { seed, age } of shots) {
      if (age < 0) continue;
      const ms = pressureTime(age);
      let start = 0,
        cel = 0;
      for (const hold of clock) {
        if (ms < start + hold) break;
        start += hold;
        cel++;
      }
      if (cel >= clock.length || (quiet && cel > 4)) continue;
      const rand = (n) => lot(seed, n);
      const flip = (heavy || sniper || pistol) && seed % 2 ? -1 : 1;
      const blast = !quiet && cel < 2;
      if (blast) {
        const peak = cel ? 9 : 11,
          reach = (cel ? 0.59 : 1) * (0.85 + rand(0) * 0.27) * (fast ? 0.83 : sniper && tempered ? 0.8 : 1);
        const head = reach * lift * axial;
        // At the low iron sight the axial pulse is behind the front blade.
        const nose = heavy && eye === 2 ? head * 0.45 : head;
        if (pistol) {
          // A short, broad plug collapses between two swept fins. Quickdraw
          // pinches the plug into a faster, narrower pair of streams.
          const width = quickdraw ? 0.19 : 0.245;
          jet([x, y], spot(nose * (quickdraw ? 0.45 : 0.68), 0), width * reach, peak);
        } else if (sniper) {
          // A narrow pressure spike with two short blue facets at its
          // base. At the eye it foreshortens behind the front blade.
          const point = head * (eye === 0 ? 1.35 : eye === 1 ? 0.87 : eye === 2 ? 0.2 : 0.58);
          jet([x, y], spot(point, 0), 0.145 * reach, peak);
          if (barrel !== 2)
            for (const s of [-1, 1]) {
              const wing = s * reach * (eye >= 2 ? 0.95 : 0.36) * (0.87 + 0.22 * rand(701 + s * flip));
              const edge = spot(point * 0.28, wing * 0.74);
              jet([x, y], edge, 0.112 * reach, peak);
              jet(edge, spot(point * 0.64, wing), 0.046 * reach, peak - 1);
            }
        } else if (shotgun) {
          // A single throat. The slug draws the hot core forwards while
          // Concussion splits at the lip, leaving only a short plug of gas.
          jet([x, y], spot(nose * (concussion ? 0.4 : 1.12), 0), 0.26 * reach, peak);
        } else jet([x, y], spot(nose, rand(1) * 0.18 - 0.09), (heavy ? 0.25 : 0.21) * reach, peak);
        for (const s of [-1, 1]) {
          const u = head * (0.52 + 0.46 * rand(4 + s));
          const v = reach * spread * s * (0.83 + 0.29 * rand(7 + s * flip));
          if (!pistol && !shotgun && !sniper && axial < 1) jet([x, y], spot(v * (1 - axial), 0), 0.12 * reach, peak);
          if (barrel === 2) {
            for (let i = 0; i < 2; i++) {
              const p = ports ? ports[i][s < 0 ? 0 : 1] : spot(-(0.23 + 0.29 * i) * axial, 0);
              const across = s * size * reach * (1 - 0.19 * i);
              const forward = size * u * (1 - 0.63 * i);
              const q = ports
                ? [
                    p[0] + across * Math.cos(spin) + forward * Math.sin(spin),
                    p[1] + across * Math.sin(spin) - forward * Math.cos(spin),
                  ]
                : spot(-(0.31 + 0.29 * i) * axial, v * 1.42);
              jet(p, q, 0.11 * reach, peak);
            }
          } else if (pistol) {
            const fin = spot(u * 0.28, v * (quickdraw ? 0.48 : 0.86));
            jet([x, y], fin, reach * 0.14, peak);
            jet(fin, spot(u * (quickdraw ? 1.07 : 0.72), v * (quickdraw ? 0.62 : 0.46)), reach * 0.08, peak - 1);
          } else if (heavy) {
            // Squared shoulders pinch back towards the axis. On the second
            // cut the pressure drops and the shoulders separate from the lip.
            const lip = spot(head * (cel ? 0.41 : 0.17), v * 0.14);
            const shoulder = spot(head * 0.44, v * 0.61);
            jet(lip, shoulder, 0.125 * reach, peak);
            jet(shoulder, spot(u + head * 0.1, v * 0.46), 0.085 * reach, peak - 1);
          } else if (!shotgun && !sniper) {
            const bend = spot(u * 0.52, v * 0.66);
            jet([x, y], bend, 0.16 * reach, peak);
            jet(bend, spot(u, v), 0.1 * reach, peak - 1);
          }
        }
      }
      const t = start / 1000;
      // Once released the spray is independent of subsequent weapon kicks.
      // At the ready muzzle, 18px spans ~0.136m. Fall is 0.5 * g * t².
      const launch = (quiet ? 0.42 : 1) * (0.42 + 1.17 * (1 - Math.exp(-14 * t)));
      const fall = (0.5 * 9.8 * t * t) / 0.136;
      if (sniper && !quiet && cel < 5) {
        // The liquid cuff stretches downrange and breaks into beads. Its
        // top and bottom flatten to a single line in a full side view.
        const cross = eye ? 0.58 : Math.sqrt(1 - axial * axial);
        const radius = (0.22 + launch * 0.42) * (tempered ? 0.78 : 1);
        const base = (eye === 0 ? 0.76 : eye === 1 ? 0.45 : 0.22) * axial * launch;
        for (let i = 0; i < 32; i++) {
          if (rand(720 + i) < cel * 0.2) continue;
          const a = ((i + rand(753)) * Math.PI) / 16;
          const r = radius * (1 + cel * 0.16 * (rand(760 + i) - 0.5));
          const [X, Y] = spot(base + cross * r * Math.cos(a), flip * r * Math.sin(a));
          mark(Math.floor(X - kick[0]), Math.floor(Y - kick[1] + size * fall), cel < 2 ? (i < 16 ? 6 : 5) : 4);
        }
      }
      if (shotgun && !quiet && cel < 5) {
        // The slug sheds a tight collar of water. Eight pellet trails open
        // a wider cone. From the side the round mouth flattens to an ellipse.
        // Shorten the fan at the eye so a trail cannot emerge again on
        // the far side of the clear reticle as an isolated tongue of fire.
        const cross = eye ? 0.32 : Math.sqrt(1 - 0.94 * axial * axial);
        const radius = launch * spread * (concussion ? 1.65 : 1.08);
        const turn = rand(601) * Math.PI * 0.25;
        for (let i = 0; i < 8; i++) {
          const angle = turn + (i * Math.PI) / 4;
          const r = radius * (0.89 + 0.22 * rand(610 + i));
          const forward = (concussion && !eye ? 0.6 : 0.23) + 0.45 * launch + 0.16 * rand(620 + i);
          const u = forward * axial * lift + cross * r * Math.cos(angle),
            v = r * Math.sin(angle);
          const [a, b] = spot(u, v);
          if (concussion && blast) jet(spot(u * 0.24, v * 0.24), [a, b], cel ? 0.038 : 0.07, cel ? 9 : 11);
          const X = Math.floor(a - kick[0]),
            Y = Math.floor(b - kick[1] + size * fall);
          mark(X, Y, cel < 2 ? 6 : cel < 4 ? 5 : 4);
          if (cel < 3 && size >= 10) mark(X, Y + 1, 3);
        }
      }
      if (heavy && !quiet && cel < (fast ? 4 : 6)) {
        // Two curls of liquid shear off the bolt. Seen from an actor's
        // side they narrow to an ellipse. Looking down the bore opens it.
        const cross = eye ? 0.83 : Math.sqrt(1 - 0.94 * axial * axial);
        const swell = launch * (fast ? 0.76 : 1);
        for (const s of [-1, 1]) {
          const span = (0.67 + 0.36 * swell) * (0.91 + rand(400 + s * flip) * 0.21);
          for (let i = 0; i < 19; i++) {
            const n = 440 + i + s * 20;
            if (rand(n) < (cel - 1) * 0.24) continue;
            const angle = (i - 9) * 0.119 + (rand(n + 50) - 0.5) * 0.095 * cel;
            const r = span * (1 + (rand(n + 100) - 0.5) * cel * 0.09);
            const along = (0.33 + swell * 0.65) * axial + cross * Math.sin(angle) * r * 0.68;
            const [a, b] = spot(along * lift, s * spread * r * Math.cos(angle));
            const X = Math.floor(a - kick[0]),
              Y = Math.floor(b - kick[1] + size * fall);
            mark(X, Y, cel < 2 && i < 9 ? 6 : cel < 3 ? 5 : 4);
            if (size >= 10 && i < 14 && cel < 3) mark(X, Y + 1, 3);
          }
        }
      }
      for (let n = 0; n < (quiet ? 3 : pistol ? (quickdraw ? 4 : 6) : fast || sniper ? 6 : 10); n++) {
        const s = n % 2 ? -1 : 1;
        const u = mix(rand(330 + n) - 0.5, lift * (0.35 + rand(14 + n) * 0.83), axial);
        const v = s * spread * (0.38 + rand(25 + n) * 1.04) * (sniper ? 0.72 : 1);
        if (cel > 0 && cel < 7) {
          for (let k = 0; k < 8; k++) {
            const f = launch * (0.25 + rand(40 + 8 * n + k) * 0.64);
            const [a, b] = spot(f * u, f * v);
            const w = size * (0.06 + t);
            mark(
              Math.floor(a - kick[0] + w * (rand(130 + n * 8 + k) - 0.5)),
              Math.floor(b - kick[1] - t * size + w * (rand(211 + n * 8 + k) - 0.5)),
              cel < 3 && k < 2 ? 2 : 1,
            );
          }
        }
        // The wrist has two extra holds. A pair of large drops outlasts
        // the fine mist and falls through those last two exposures.
        if (!(pistol && n < 2) && cel > 4 + rand(301 + n) * 6) continue;
        const [a, b] = spot(launch * u, launch * v);
        const i = Math.floor(a - kick[0]),
          j = Math.floor(b - kick[1] + size * (fall - t * rand(315 + n) * 2.7));
        const light = quiet || cel > 6 ? 4 : cel > 2 ? 5 : 6;
        if (n < 4 && size >= 10 && !quiet) {
          mark(i, j + 1, light - 1);
          mark(i - s, j, 3);
        }
        mark(i, j, light);
      }
    }
  }
  return { fluid, blue, density, hydraulic };
}
