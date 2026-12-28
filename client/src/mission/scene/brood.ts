// The Lattice Bulwark's brood and broken shell (`effects.js` of its own build): each pod's root, membrane, plates
// and hatching burst, and the splinters and seep a broken shoulder throws. Both are drawn from the run's clock alone.
import type { Point } from '../render/g.ts';
import type { Host, Pod } from '../run.ts';
import { braced, carapace } from './bulwark.ts';
import { shellGuard } from './bulwarkFx.ts';
import { gold } from './draw.ts';
import { attackFloor } from './level.ts';
import { g, prefs } from './frame.ts';
import { groundStamp } from './groundStamp.ts';
import { clamp, cos, ease, hypot, max, min, mix, pi, sin } from './shared.ts';
import { floorStamp, hashFloat } from './smoke.ts';

// Each shoulder sheds a fixed fan of splinters. The splinters ricochet once,
// then lie where they landed. Evaluate from age so a seek or pause is exact.
/** The shell a broken shoulder threw, and its seep in flight, at `t`. */
export function brokenShell(e: Host, t: number) {
  if (braced(e, t)) shellGuard(e, t, (t - e.shattered!) / carapace);
  for (const w of e.wounds ?? []) {
    const age = max(0, t - w.born),
      s = w.j ? 1 : -1,
      C = cos(w.yaw),
      S = sin(w.yaw);
    const flash = 1 - ease(age / 0.31);
    if (flash > 0) {
      g.glow(w.x - 0.18 * S, w.y, w.z + 0.18 * C, 0.93, gold, flash * 0.88);
      if (!prefs.steady) g.light(w.x, w.y, w.z, '#ff592c', flash * 0.6, 3.25, 'lattice');
    }
    for (let k = 0; k < 10; k++) {
      const n = k + w.j * 10,
        size = 0.042 + 0.083 * hashFloat(n);
      const vx = s * (0.37 + 1.65 * hashFloat(n + 25)),
        vz = 2.46 * hashFloat(n + 52) - 0.61;
      const vy = 3.42 * hashFloat(n + 88) - 0.55,
        base = attackFloor(w.x, w.z) + 0.04 + 0.42 * size;
      const end = (vy + Math.sqrt(vy * vy + 26.4 * max(0, w.y - base))) / 13.2;
      const u = min(age, end),
        v = clamp((age - end) / 0.23),
        q = u + v * 0.107;
      const x = w.x + q * (vx * C - vz * S),
        z = w.z + q * (vx * S + vz * C);
      const y = (age < end ? w.y + vy * u - 6.6 * u * u : attackFloor(x, z) + 0.04 + 0.42 * size) + 0.32 * v * (1 - v);
      // Tapered quartz chip with a warm cleavage plane and a thick dark back.
      const a = n * 2.4 + q * 4,
        b = age < end ? n + q * 9 : (n + end * 9) * (1 - v);
      const p = (l: number, h: number, r: number): Point => [
        x + size * ((l * cos(b) - h * sin(b)) * cos(a) - r * sin(a)),
        y + size * (l * sin(b) + h * cos(b)),
        z + size * ((l * cos(b) - h * sin(b)) * sin(a) + r * cos(a)),
      ];
      const head = p(1.43, 0, 0),
        heel = p(-0.92, -0.27, 0),
        l = p(-0.33, -0.23, -0.47),
        r = p(-0.44, -0.23, 0.43),
        ridge = p(-0.27, 0.36, 0);
      g.tri(head, ridge, l, k % 4 ? '#b82838' : '#b2632a');
      g.tri(head, ridge, r, k % 4 ? '#ee5043' : '#ffc364');
      g.tri(l, ridge, heel, '#72182c');
      g.tri(r, ridge, heel, '#471128');
      g.quad(head, l, heel, r, '#6f1423');
    }
  }
  if (prefs.blood === false) return;
  for (const b of e.drops ?? []) {
    const q = t - b.born,
      amber = b.amber;
    const at = (f: number): [number, number, number] => [b.x + b.vx * f, b.y + b.vy * f - 6.6 * f * f, b.z + b.vz * f];
    const tip = at(q),
      neck = at(max(0, q - 0.024)),
      tail = at(max(0, q - 0.062));
    g.rod(tail, neck, 0.016, amber ? '#b35a2a' : '#81162a', 4);
    g.rod(neck, tip, 0.036, amber ? '#ffaf44' : '#b52738', 4);
    if (amber) g.glow(...tip, 0.2, '#ff702b', 0.54);
  }
}

// The crystal root, cocoon and burst use absolute simulation time. The
// fragments end in the same spots on playback, pause and camera changes.
/** A brood pod at `t`: its root along the deck, its membrane and plates, and its opening. */
export function broodNest(p: Pod, t: number) {
  const { x, z, fromX, fromZ, born, hatch, hatched, cancelled } = p;
  if (t < born) return;
  const shot = cancelled !== null && p.shot;
  const failed = cancelled !== null && !shot,
    open = hatched !== null || shot;
  const age = (failed ? cancelled : t) - born,
    dt = open ? max(0, t - (shot ? cancelled : hatched!)) : 0;
  const retract = failed ? 1 - ease((t - cancelled) / 0.37) : 1;
  if (retract === 0) return;
  const phase = clamp(age / max(0.001, hatch - born));
  const seed = (p.id | 0) * 191 + 17,
    rand = (i: number) => hashFloat(seed + i);
  // At .2 s the membrane fills the shootable volume. It then pulses
  // in place without pulling away from the shot test.
  const rise = ease((age - 0.092) / 0.108) * retract;
  const flash = 1 - ease(dt / 0.24),
    split = ease(dt / 0.18);
  const beat = 0.5 - 0.5 * cos(phase * phase * 17 + phase * 8);
  const heat = rise * flash * (0.44 + 0.35 * beat + 0.21 * phase);
  const spin = rand(0) * 2 * pi;
  // Solid thin ribbons keep the blue deck visible between the branches.
  // Their top surface clears floor markings and stays below the dodge lanes.
  const dx = x - fromX,
    dz = z - fromZ,
    length = hypot(dx, dz) || 1;
  const sx = -dz / length,
    sz = dx / length;
  const nose = ease(age / 0.14) * retract;
  const trace = (u: number, w: number): [number, number] => [fromX + dx * u + sx * w, fromZ + dz * u + sz * w];
  const vein = (a: [number, number], b: [number, number], r: number, c: string, h: number) => {
    const i = b[0] - a[0],
      j = b[1] - a[1],
      d = hypot(i, j);
    if (d < 0.002) return;
    const u = (-j * r) / d,
      v = (i * r) / d;
    g.quad(
      [a[0] - u, h, a[1] - v],
      [a[0] + u, h, a[1] + v],
      [b[0] + u * 0.74, h, b[1] + v * 0.74],
      [b[0] - u * 0.74, h, b[1] - v * 0.74],
      c,
    );
  };
  if (dt < 2.1) {
    const n = min(22, max(7, Math.ceil(length * 2.65)));
    let a = trace(0, 0);
    const fade = 1 - ease((dt - 0.41) / 1.69);
    for (let j = 1; j <= n && (j - 1) / n < nose; j++) {
      const next = min(j / n, nose),
        bend = sin((j * pi) / n) * (rand(j) * 0.57 - 0.28);
      const b = trace(next, bend * min(1, nose * n - j + 1));
      const hot = dt < 0.22 && j / n > nose - 0.21,
        thick = (0.061 + 0.027 * rand(j + 32)) * fade;
      vein(a, b, thick, '#27121e', 0.061);
      if (dt < 0.52) vein(a, b, thick * 0.54, hot ? '#ef5067' : '#91213b', 0.066);
      if (j % 3 === 1) {
        const spur = trace(next - 0.04, (j % 2 ? 1 : -1) * (0.21 + 0.39 * rand(j + 60)) + bend);
        vein(b, spur, 0.038 * fade, hot ? '#b42949' : '#471325', 0.063);
      }
      a = b;
    }
    if (age < 0.14) g.glow(a[0], 0.123, a[1], 0.67, '#fb305c', retract * 0.72);
  }
  if (rise < 0.002) return;
  // A seeded pool is all that remains between the broken shell plates.
  const pool = floorStamp('hatch' + (seed & 3), 64, 64, (b) => {
    const salt = (seed & 3) * 171;
    for (let j = 0; j < 512; j++) {
      const u = hashFloat(salt + j + 6) * 2 * pi;
      const r = hashFloat(salt + 3 * j + 66) ** 2 * (24 + 5 * cos(6 * u));
      const m = r < 16 ? 4 : 2;
      b.fillStyle = ['#110d1a', '#23101d', '#421123', '#31111a', '#501220'][j % 5]!;
      b.fillRect(Math.round(31 + r * cos(u)), Math.round(31 + r * sin(u)), m, j % 7 ? m : 1);
    }
  });
  const width = rise * (1.54 + 0.77 * ease(dt / 0.81));
  groundStamp(pool, x, 0.067, z, width, width * 0.93, spin);
  const base = 0.069,
    peel = 1 - ease(dt / 0.33);
  const polar = (a: number, r: number, h: number): Point => [x + cos(a) * r, base + h, z + sin(a) * r];
  // A blood-filled membrane pushes through the floor before the outer
  // splints split at their tips. The meat folds below the emerging legs.
  if (dt < 0.32) {
    const u = rise * (1 - ease(dt / 0.32));
    const w = (0.47 + 0.045 * beat) * u,
      h = (0.76 + 0.08 * beat + 0.07 * phase) * u;
    const cap = polar(spin, 0.049 * u, h),
      n = 10;
    const band = (k: number, level: number) =>
      polar(
        spin + (k * 2 * pi) / n + level * 0.09,
        w * (level === 0 ? 0.64 : level === 1 ? 1 : 0.76),
        h * [0, 0.41, 0.78][level]!,
      );
    for (let k = 0; k < n; k++) {
      const c = band(k, 1),
        d = band(k, 2),
        q = band(k + 1, 1),
        r = band(k + 1, 2);
      g.quad(band(k, 0), c, q, band(k + 1, 0), k % 2 ? '#69102d' : '#4a1123');
      g.quad(c, d, r, q, k % 3 ? '#af193b' : '#78213d');
      g.tri(d, cap, r, k % 3 ? '#df3a51' : '#a62b46');
      if (k % 2 === 0) {
        const color = beat > 0.48 ? '#ff9890' : '#ed5662';
        g.rod(c, d, (0.019 + 0.009 * beat) * u, color, 3);
        g.rod(d, cap, 0.014 * u, color, 3);
      }
    }
    g.glow(x, base + h * 0.98, z, 0.71 * rise, '#ff507a', 0.82 * heat);
  }
  // Paired faces and a narrow bright cutting edge on each hooked plate.
  const size = rise * (0.45 + 0.55 * peel);
  for (let j = 0; j < 7; j++) {
    const a = spin + (j * 2 * pi) / 7,
      off = rand(110 + j);
    const height = rise * ((0.52 + 0.33 * off + 0.13 * phase) * peel + 0.071);
    const center = polar(a, 0.2 * size, 0),
      edge = polar(a, 0.54 * size, height * 0.31);
    const left = polar(a - 0.36, 0.43 * size, height * 0.25),
      right = polar(a + 0.36, 0.43 * size, height * 0.33);
    const tip = polar(a + 0.13, size * (0.21 + 0.26 * off + split * 0.93), height);
    g.tri(center, left, edge, '#371326');
    g.tri(center, edge, right, '#751632');
    g.tri(left, edge, tip, peel > 0.2 ? '#9d1434' : '#5b1523');
    g.tri(right, edge, tip, peel > 0.2 ? '#59112d' : '#32111c');
    g.tri(center, left, tip, '#501327');
    g.tri(center, right, tip, '#7e1735');
    const rim: Point = [mix(edge[0], left[0], 0.23), mix(edge[1], left[1], 0.23), mix(edge[2], left[2], 0.23)];
    g.tri(rim, edge, tip, heat > 0.5 ? '#ff6b73' : peel > 0.25 ? '#ca2848' : '#852039');
  }
  if (heat > 0.01) {
    g.glow(x, base + 0.22, z, 1.49, '#f52049', heat * 0.61);
    g.glow(x, base + 0.064, z, 2.12, '#c91e45', heat * 0.45);
  }
  if (!open) return;
  // Splinters and ichor leave the opening on short ballistic arcs.
  if (dt < 0.26) g.glow(x, base + 0.39, z, 1.34, shot ? '#ffb0a1' : '#fe5f86', flash * (prefs.steady ? 0.48 : 0.89));
  for (let j = 0; j < 19; j++) {
    const chip = j < 7;
    if (!chip && dt > 0.94) break;
    const a = spin + j * 2.4,
      speed = 0.7 + rand(160 + j) * 1.21;
    const lift = (shot ? 0.74 : 1.24) + rand(190 + j) * 2.19,
      start = 0.36 + 0.2 * rand(220 + j);
    const land = (lift + Math.sqrt(lift * lift + 26.4 * start)) / 13.2;
    const u = min(dt, land),
      h = max(0.004, start + u * (lift - 6.6 * u));
    const path = (v: number) => polar(a, 0.07 + speed * v, max(0.004, start + v * (lift - 6.6 * v)));
    if (!chip) {
      if (dt < land) g.rod(path(u), path(u - 0.042), 0.025, j % 3 ? '#93142c' : '#ec4751', 3);
      continue;
    }
    const tumble = a + u * (5 + rand(250 + j) * 8),
      width = 0.055 + 0.036 * rand(281 + j);
    const rad = 0.07 + speed * u;
    const point = (r: number, d: number, v: number): Point => [
      x + (rad + r) * cos(a) - d * sin(a),
      base + h + v,
      z + (rad + r) * sin(a) + d * cos(a),
    ];
    const tip = point(width * (1.2 + 0.36 * cos(tumble)), 0, width * (dt < land ? sin(tumble) : 0.47));
    const l = point(-width, -width * 0.61, 0),
      r = point(-width, width * 0.61, 0);
    const ridge = point(-width * 0.56, 0, width * 0.87);
    g.tri(tip, l, ridge, '#ba2941');
    g.tri(tip, r, ridge, '#721128');
    g.tri(ridge, l, r, '#501727');
    if (dt < land) g.tri(tip, l, r, '#de4953');
  }
}
