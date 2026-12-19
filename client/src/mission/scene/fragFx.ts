// The frag's world effects (`frag-fx.js`): its sparks on each impact, its smoke, and its burst.
// All phases sample age in seconds. No persistent emitter, shared PRNG or
// simulation mutation: pausing, replay seeking and slow motion agree.
import { deckLevel, type Ramps } from '../wreck/incline.ts';
import type { Point } from '../render/g.ts';
import { g } from './frame.ts';
import { clamp, cos, ease, hypot, max, min, mix, pi, sin } from './shared.ts';
import { floorStamp, hashFloat } from './effects.ts';

/** The sparks of an impact at `x, y, z`, `age` seconds after it. */
export function fragImpactFX(x: number, y: number, z: number, age: number, steady: boolean, seed = 0) {
  if (age < 0 || age > 0.24) return;
  const t = age,
    k = 1 - t / 0.24,
    b = hashFloat(seed) * 2 * pi;
  const count = steady ? 3 : 7;
  for (let i = 0; i < count; i++) {
    const a = b + i * 2.4,
      u = 0.34 + hashFloat(11 * i + seed) * 1.1,
      v = 1 + hashFloat(37 * i + seed) * 2;
    const p = (s: number): Point => [x + v * s * cos(a), y + 0.012 + s * (u - 6.6 * s), z + v * s * sin(a)];
    const point = p(t);
    if (point[1] <= 0.015) continue;
    g.rod(p(max(t - 0.026, 0)), point, 0.006 + 0.005 * k, i % 3 ? '#f69239' : '#ffd981', 3);
    g.glow(...point, 0.078, '#ff8730', k * 0.76);
  }
  if (!steady && age < 0.061) g.glow(x, y + 0.04, z, 0.32, '#ffbc60', 0.78 * (1 - age / 0.061));
}

// The renderer uses cutout materials. Ordered holes break up smoke instead of
// a semitransparent quad; the same noise sample is followed as each puff cools.
/** A puff of the frag's smoke: its noise `variant`, how hot and how faded, each cut to the stamps' steps. */
export const fragCloud = (() => {
  const ember = [
    '#151724',
    '#2a2529',
    '#403032',
    '#593331',
    '#823725',
    '#b7491e',
    '#e4641c',
    '#ff8a21',
    '#ffae3c',
    '#ffd671',
    '#ffefa7',
    '#fff6cf',
    '#fffff1',
  ];
  const ash = ['#10161f', '#1e222c', '#252935', '#30333b', '#3e4146', '#4d4d4d', '#686560', '#88796a'];
  const noise = (x: number, y: number, s: number) => {
    const u = Math.floor(x),
      v = Math.floor(y),
      f = ease(x - u),
      t = ease(y - v);
    const h = (i: number, j: number) => hashFloat((u + i) * 137 + (v + j) * 73 + s);
    return mix(mix(h(0, 0), h(1, 0), f), mix(h(0, 1), h(1, 1), f), t);
  };
  const grain: Float32Array[] = [],
    N = 40;
  function field(id: number) {
    if (grain[id]) return grain[id];
    const map = (grain[id] = new Float32Array(N * N * 3));
    for (let i = 0; i < N * N; i++) {
      const x = ((i % N) + 0.5) / N,
        y = (Math.floor(i / N) + 0.5) / N,
        s = 917 * id;
      const body = noise(x * 5, y * 5, s),
        curl = noise(x * 12, y * 12, s + 9),
        grit = noise(x * 27, y * 27, s + 27);
      map[i * 3] =
        1 - hypot(x - 0.5, y - 0.5) * 2.5 + (body - 0.54) * 0.58 + (curl - 0.47) * 0.22 + (grit - 0.5) * 0.13;
      map[i * 3 + 1] = 0.55 * body + 0.32 * curl + 0.13 * grit;
      map[i * 3 + 2] = hashFloat(i + 98371 + id * 13);
    }
    return map;
  }
  return (variant: number, heat: number, fade: number) => {
    const id = variant % 4,
      H = Math.round(clamp(heat) * 9),
      D = Math.round(clamp(fade) * 7);
    return floorStamp('fragCloud' + id + '_' + H + '_' + D, N, N, (b) => {
      const map = field(id);
      for (let i = 0; i < N * N; i++) {
        const d = map[3 * i]!,
          n = map[3 * i + 1]!,
          a = map[3 * i + 2]!,
          y = Math.floor(i / N);
        if (d <= 0 || a > clamp(d * 3.6 + 0.075) * (1 - D / 7)) continue;
        const lit = H / 9,
          up = 1 - y / N;
        const coal = clamp((d - 0.2) * 0.42 + (n - 0.5) * 0.97 - up * 0.29 + (lit - 0.24) * 1.26);
        if (coal > 0 && H > 0) b.fillStyle = ember[Math.round(1 + 11 * coal)]!;
        else b.fillStyle = ash[Math.round(7 * clamp(n * 0.95 + 0.37 * up - 0.34 * d - 0.13 + H * 0.014))]!;
        b.fillRect(i % N, y, 1, 1);
      }
    });
  };
})();

/** The frag's burst at `x, y, z`, `age` seconds after the fuse. */
export function fragBurstFX(
  x: number,
  y: number,
  z: number,
  age: number,
  steady: boolean,
  seed = 0,
  ramps: Ramps = [],
) {
  if (age < 0 || age >= 2.2) return;
  // The first captured exposure includes 24 ms of expansion. Ease back
  // onto the simulation clock after the flash, before any steel lands.
  const t = age + 0.024 * (1 - clamp(age / 0.16)) ** 2,
    deck = deckLevel(ramps, x, z),
    ground = y - deck < 0.45;
  const rand = (i: number) => hashFloat(7159 + seed * 197 + i),
    base = rand(0) * 2 * pi;
  const p = (a: number, r: number, h: number, relative = false): [number, number, number] => {
    const u = x + cos(a) * r,
      v = z + sin(a) * r,
      level = deckLevel(ramps, u, v);
    return [u, max(level + 0.024, relative ? level + h : h), v];
  };
  // Keep large, nearly clipped quads from filling the viewport if a player
  // walks into the smoke column. Dispersion increases inside one metre.
  const parcel = (id: number, heat: number, fade: number, pt: Point, w: number, h: number) => {
    const d = (pt[0] - g.cam.x) * sin(g.cam.yaw) - (pt[2] - g.cam.z) * cos(g.cam.yaw);
    const vis = ease((d - 0.18) / 0.96);
    if (vis < 0.02 || fade >= 0.94) return;
    const k = 0.63 + 0.37 * vis;
    g.sprite(fragCloud(id, heat, 1 - (1 - fade) * vis), ...pt, w * k, h * k);
  };
  const pulse = 1 - ease(t / 0.18),
    fire = 1 - ease((t - 0.06) / 0.39),
    force = steady ? 0.4 : 1;
  const flare = 0.17 * fire + 0.98 * pulse;
  if (flare > 0.002) g.light(x, y + 0.53, z, '#ff9441', flare * force, 4.6 + 2.7 * pulse);
  // Tiny lens of hot gas on ignition, followed by the main detonation.
  if (t < 0.31) {
    const d = 0.39 + 1.11 * ease(t / 0.11);
    g.glow(x, y + 0.38, z, 4.18 * d, '#ff7720', (0.44 * pulse + 0.34 * fire) * force);
    if (t < 0.14) g.glow(x, y + 0.46, z, 2.6 * d, '#fff6d0', (1.82 - (1.82 * t) / 0.14) * force);
  }
  // An expanding skirt of deck dust, interrupted by jets and small flashes.
  // It remains on the deck when the combustion column starts to rise.
  if (ground && t < 0.8) {
    for (let j = 0; j < 24; j++) {
      const a = base + j * 2.4,
        dt = t - 0.032 * rand(100 + j);
      if (dt < 0) continue;
      const r = (2.34 + 1.47 * rand(141 + j)) * (1 - Math.exp(-10 * dt));
      const f = dt / (0.43 + 0.33 * rand(61 + j));
      if (f >= 1) continue;
      const w = (0.9 + 0.69 * rand(263 + j)) * (0.44 + ease(dt / 0.27));
      parcel(j, clamp(0.62 - 4.5 * dt), 0.23 + 0.77 * ease(f), p(a, r, 0.03, true), w, w * (0.15 + 0.22 * f));
      if (dt < 0.15) {
        const pt = p(a, r, 0.055, true);
        g.rod(p(a, r * 0.78, 0.075, true), pt, 0.009, j % 2 ? '#f17b27' : '#ffd889', 3);
        g.glow(...pt, 0.34, '#ffa452', (0.95 - 6 * dt) * force);
      }
    }
  }
  // Volumetric plume. Different parcels are advected by the rising pocket,
  // then drag, buoyancy and crossflow split it into cool branches.
  for (let j = 0; j < 19; j++) {
    const i = 310 + j * 7,
      a = base + j * 2.4,
      core = j < 4;
    const u = t - (core ? 0 : 0.026 + 0.07 * rand(i)),
      life = core ? 1.64 + 0.52 * rand(i + 1) : 0.83 + 1.17 * rand(i + 1);
    if (u < 0 || u >= life) continue;
    const rise = 1 - Math.exp(-6.5 * u),
      q = u / life;
    const r = (core ? 0.31 : 0.74 + 0.89 * rand(i + 2)) * rise;
    const h = (core ? 0.53 : 1.73 * rand(i + 3)) * rise + u * (0.48 + rand(i + 4) * 0.72);
    const width = (core ? 2.1 : 1 + 0.66 * rand(i + 5)) * (0.25 + 0.74 * (1 - Math.exp(-17 * u)) + 0.33 * u);
    const heat = clamp(1.11 - (core ? 2.88 : 3.65) * u - 0.22 * rand(i + 6));
    const fade = ease((q - 0.15) / 0.85);
    const py = max(0.01, y + h - width * 0.23),
      pt = p(a, r, py);
    pt[0] += 0.29 * u + 0.22 * sin(3 * u + j) * rise;
    parcel(j, heat, fade, pt, width, width * (0.88 + 0.27 * rand(i + 2)));
  }
  // A handful of short-lived directed jets under the high speed fragments.
  // Their incandescent tips outrun the dark smoke at the base.
  if (t < 0.58)
    for (let j = 0; j < 10; j++) {
      const i = 502 + j * 8,
        a = base + j * 2.4,
        dt = t - 0.022 * rand(i);
      if (dt < 0) continue;
      const rise = 1 - Math.exp(-12.5 * dt);
      const lift = (j % 4 === 0 ? 2.83 : 0.38 + 1.92 * rand(i + 1)) * rise;
      const reach = (j % 4 === 0 ? 0.7 : 1.92 + 1.08 * rand(i + 2)) * rise;
      for (let m = 0; m < 4; m++) {
        const k = 0.96 - 0.155 * m;
        const w = (0.44 + 0.22 * m + 0.27 * rand(i + 4 + m)) * (0.27 + 0.73 * rise);
        const life = 0.29 + 0.063 * m + 0.044 * rand(i + 3);
        if (dt >= life) continue;
        const temp = clamp(0.78 + 0.071 * m - dt * 4.3);
        const pt = p(a + 0.04 * sin(i + m), reach * k, y + 0.13 + lift * k + 0.36 * t);
        parcel(m + j, temp, ease((dt / life - 0.39) / 0.61), pt, w, w * (0.64 + 0.26 * rand(i + 3)));
      }
    }
  // A jagged shock front. The ribbon width faces the viewer, but every
  // endpoint travels in world space and is clipped by room geometry.
  if (t < 0.37)
    for (let j = 0; j < (steady ? 18 : 46); j++) {
      const i = 650 + j * 5,
        dt = t - 0.023 * rand(i),
        life = 0.11 + 0.22 * rand(i + 1);
      if (dt < 0 || dt > life) continue;
      const a = base + j * 2.4,
        up = rand(i + 2),
        speed = 19 + 21 * rand(i + 3),
        h = 1 - dt / life;
      const pos = (s: number) => {
        const r = (speed * s) / (1 + 3.4 * s);
        return p(a, r * (1 - 0.61 * up), y + 0.06 + r * up * 0.89 - s * s * 5);
      };
      const tail = pos(max(0, dt - 0.022 - 0.049 * h * h)),
        head = pos(dt);
      const w = (0.023 + 0.082 * rand(i + 4)) * h * h;
      if (w > 0.004) {
        const off = (p: Point, s: number): Point => [
          p[0] + cos(g.cam.yaw) * w * s,
          p[1] + w * s * 0.67,
          p[2] + sin(g.cam.yaw) * w * s,
        ];
        g.tri(off(tail, -1), off(tail, 1), head, j % 3 ? '#ef681a' : '#ffe99b');
      }
      g.rod(pos(max(0, dt - 0.034)), head, 0.007 + 0.012 * h, h > 0.58 ? '#fff0ae' : '#ff9131', 3);
      if (j % 2) g.glow(...head, 0.3, '#ffa636', h * force);
    }
  // Hot spall and independently spinning hard fragments. Solve each floor
  // impact analytically so an uneven frame rate cannot erase a rebound.
  for (let j = 0; j < (steady ? 42 : 108); j++) {
    const i = 1081 + j * 8,
      a = base + j * 2.4,
      metal = j % 3 === 0,
      u = t - 0.048 * rand(i);
    if (u < 0) continue;
    const up = 0.6 + rand(i + 1) * 8.2,
      speed = metal ? 2.65 + rand(i + 2) * 6.2 : 6.8 + rand(i + 2) * 10;
    const origin = max(0.05, y - deck),
      fall = 8.8;
    const hit = (up + Math.sqrt(up * up + 4 * fall * (origin - 0.038))) / (2 * fall);
    const rebound = (2 * fall * hit - up) * (0.26 + 0.24 * rand(i + 3)),
      again = hit + rebound / fall;
    const settle = again + (rebound * 0.31) / fall,
      end = metal ? settle + 0.29 : hit + 0.14 + rand(i + 4) * 0.39;
    if (u > end) continue;
    const point = (s: number) => {
      const h =
        s < hit
          ? origin + up * s - fall * s * s
          : s < again
            ? 0.038 + (s - hit) * (rebound - fall * (s - hit))
            : s < settle
              ? 0.038 + (s - again) * (rebound * 0.31 - fall * (s - again))
              : 0.038;
      const d = min(s, hit) + clamp(s - hit, 0, again - hit) * 0.62 + clamp(s - again, 0, settle - again) * 0.35;
      return p(a, (metal ? 0.08 : 0.1) + (speed * d) / (1 + d * (metal ? 0.73 : 1.57)), h, true);
    };
    const pt = point(u);
    const k = clamp((end - u) / 0.23);
    if (metal) {
      const w = (0.036 + 0.073 * rand(i + 5)) * k;
      const spin = 12 + 20 * rand(i + 6),
        r = spin * min(u, settle);
      g.box(...pt, w * 1.25, w * 0.51, w * 0.8, j % 4 ? '#20232c' : '#736354', r + a, r * 0.78, r * 0.43);
      if (u < hit && j % 2 === 0) g.rod(point(max(0, u - 0.02)), pt, 0.011, '#c7642f', 3);
      if (u >= hit && u - hit < 0.077) g.glow(...point(hit), 0.19, '#ff9130', force * (1 - (u - hit) / 0.077));
    } else {
      const tint = u < 0.14 ? '#ffdf8d' : u < hit ? '#ff932c' : '#cc471e';
      g.rod(point(max(0, u - 0.023)), pt, 0.008 + 0.004 * k, tint, 3);
      if (j % 2) g.glow(...pt, 0.16, tint, 0.64 * k * force);
    }
  }
}
