// A great round landing, from orbit or the jet's bomb, at its own size. In order: a white flash, a fireball, the soil
// thrown up in a cone, dust rolling out to the ring's edge, then a tall column of smoke and embers off the hot bowl.
import type { Floor } from './debris.ts';
import { abs, add, along, type Brush, clamp, cos, exp, max, mul, PI, rng, sin, sqrt, STYLE, TONE } from './kit.ts';
import { UP, type V } from './kit.ts';

const { white, gold, orange, dirt, sand, rock, ash, coal, ochre } = TONE;

/** How long a landing is seen for. */
export const LANDING = 11;

export interface Landing {
  at: V;
  born: number;
  /** Six for the twelve-metre ring everything below is laid out for; a lighter round is drawn smaller. */
  size: number;
  seed: number;
}

/** The brush, with everything it lays brought in toward a landing by its size. */
interface Small {
  haze: Brush['haze'];
  glow: Brush['glow'];
  streak: Brush['streak'];
  quad: Brush['quad'];
  pixel: (c: V) => number;
  floor: Floor;
}
function shrunk(brush: Brush, ground: Floor, { at: o, size }: Landing): Small {
  const q = size / 6;
  const to = (c: V): V => [o[0] + (c[0] - o[0]) * q, o[1] + (c[1] - o[1]) * q, o[2] + (c[2] - o[2]) * q];
  return {
    haze: (c, w, h, ...rest) => brush.haze(to(c), w * q, h * q, ...rest),
    glow: (c, r, tint, a) => brush.glow(to(c), r * q, tint, a),
    streak: (a, b, r, ...rest) => brush.streak(to(a), to(b), r * q, ...rest),
    quad: (c, x, y, ...rest) => brush.quad(to(c), mul(x, q), mul(y, q), ...rest),
    pixel: (c) => brush.pixel(to(c)) / q,
    floor: (x, z) => o[1] + (ground(o[0] + (x - o[0]) * q, o[2] + (z - o[2]) * q) - o[1]) / q,
  };
}

/** The landing `t` seconds after it struck. */
export function drawLanding(brush: Brush, ground: Floor, e: Landing, t: number): void {
  const to = shrunk(brush, ground, e);
  const c = along(e.at, UP, 0.2);
  if (t < 0.5) flash(to, e, c, t);
  if (t < 2.2) front(to, e, t);
  if (t > 0.35 && t < 7.5) hanging(to, e, t);
  if (t < 1.7) fireball(to, e, c, t);
  if (t < 2.9) fingers(to, e, c, t);
  if (t > 0.12) column(to, e, c, t);
  if (t < 2.4) sparks(to, e, c, t);
  if (t > 0.5 && t < 9) embers(to, e, c, t);
}

const swell = (t: number) => 1 - exp(-t * 4.6);

function flash(to: Small, e: Landing, c: V, t: number): void {
  const [f, h, grow] = [clamp(1 - t / 0.16), clamp(1 - t / 0.5), swell(t)];
  to.glow(along(c, UP, 3), 30 * (0.6 + grow), orange, 0.62 * h);
  to.glow(along(c, UP, 2.4), 15, gold, 0.95 * h);
  to.glow(along(c, UP, 2), 20, white, f);
  const seed = (e.seed % 29) + t;
  to.haze(
    along(c, UP, 2.5 + 3 * grow),
    5.4 + 4 * grow,
    5 + 4 * grow,
    white,
    clamp(1.7 - t * 6.5),
    seed,
    2.1 * f + 0.8,
    5,
  );
}

/** Dust runs out fast along the ground and stops on the ring. */
function front(to: Small, e: Landing, t: number): void {
  const [ox, up, oz] = e.at;
  const reach = 11.6 * (1 - exp(-t * 3.6)) + 0.4;
  const [fade, heat, grow, r] = [clamp((2.2 - t) * 1.1), clamp(1 - t / 0.32), swell(t), rng(e.seed ^ 433)];
  for (let j = 0; j < 58; j++) {
    const a = ((j + 0.4 * r()) * 2 * PI) / 58;
    const [out, cross] = [cos(a), sin(a)];
    const d = reach * (0.95 + 0.07 * r());
    const [x, z] = [ox + d * out, oz + d * cross];
    const base = to.floor(x, z);
    const [k, seed, tall] = [r(), r() * 39, (0.4 + 0.75 * r()) * (0.35 + grow)];
    if (abs(base - up) > 2.6) continue;
    const w = reach * (0.075 + 0.03 * r());
    const tint = k > 0.5 ? ochre : sand;
    const lean: V = [-0.3 * out, tall, -0.3 * cross];
    to.quad(
      [x, base + tall * 0.5, z],
      [-cross * w, 0, out * w],
      lean,
      tint,
      (0.5 + k * 0.32) * fade,
      7,
      seed,
      heat * 0.7,
    );
    if (j % 3 === 0) continue;
    const size = (0.5 + 0.6 * k) * (0.5 + grow);
    const wake: V = [x - 0.9 * out, base + tall * 0.6, z - 0.9 * cross];
    to.haze(wake, 0.9 + 1.2 * k * (0.5 + grow), size, k > 0.6 ? dirt : sand, 0.5 * fade, seed + t * 0.4, heat * 0.5);
  }
}

/** Low dust, left hanging over the ground. */
function hanging(to: Small, e: Landing, t: number): void {
  const r = rng(e.seed ^ 77);
  const near = clamp((t - 0.35) * 2) * clamp((7.5 - t) * 0.28);
  for (let j = 0; j < 26; j++) {
    const a = j * 2.4 + r();
    const d = 2 + 9.5 * sqrt(r());
    const [x, z] = [e.at[0] + cos(a) * d + t * 0.42, e.at[2] + sin(a) * d + t * 0.1];
    const w = 1.5 + 1.9 * r() + t * 0.16;
    to.haze(
      [x, to.floor(x, z) + 0.5 + 0.45 * r(), z],
      w,
      w * 0.42,
      j % 3 ? dirt : ochre,
      0.23 * near,
      r() * 31 + t * 0.14,
    );
  }
}

/** Fire, in lobes that lift and cool to soot. */
function fireball(to: Small, e: Landing, c: V, t: number): void {
  const [r, grow] = [rng(e.seed ^ 911), swell(t)];
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4 + 0.5 * r();
    const rad = 5.2 * sqrt(r()) * (0.2 + grow);
    const heat = clamp(1 - t / (0.34 + r() * 0.85));
    const lift = (0.6 + 7.4 * r()) * (0.16 + grow) * (1 - 0.09 * rad) + t * 1.4;
    const w = (1.15 + 1.75 * r()) * (0.5 + 0.8 * grow);
    const k = r() * 41;
    const q = add(c, [rad * cos(a), lift, rad * sin(a)]);
    if (heat > 0)
      to.haze(q, w, w * (0.95 + 0.4 * r()), white, clamp(1.7 * heat), k + t * 2.1, 0.26 + heat * 1.15, STYLE.fire);
    if (t > 0.16)
      to.haze(
        q,
        w * 1.2,
        w * 1.1,
        coal,
        0.55 * clamp((t - 0.16) * 5) * clamp((1.7 - t) * 1.1),
        k + t * 0.7,
        0.95 * heat,
      );
  }
}

/** Soil: heavy fingers thrown up and out, falling back under their own weight. */
function fingers(to: Small, e: Landing, c: V, t: number): void {
  const r = rng(e.seed ^ 1291);
  for (let i = 0; i < 34; i++) {
    const a = (((i + 0.7 * r()) * 2 * PI) / 34) * 3;
    const [out, rise, k, tone] = [2.4 + 7 * r(), 9 + 13.5 * r(), r() * 37, r()];
    const tint: V = tone > 0.62 ? rock : tone > 0.3 ? [0.36, 0.235, 0.165] : dirt;
    for (let j = 0; j < 5; j++) {
      const lag = t - j * 0.055 * (1 + 0.5 * tone);
      if (lag <= 0) continue;
      const away = 1.2 + out * lag * (1 - 0.12 * lag);
      const y = rise * lag - 7.6 * lag * lag;
      if (y < -0.6) continue;
      const w = (0.34 + 0.3 * tone + lag * 0.62) * (1 - 0.1 * j);
      const alpha = clamp(1.25 - t * 0.44) * (0.92 - 0.1 * j);
      const q = add(c, [cos(a) * away, y, sin(a) * away]);
      to.haze(q, w, w * 1.5, tint, alpha, k + j * 3 + t * 0.5, 0.6 * clamp(1 - t * 3.2));
    }
  }
}

/** A column of smoke with a rolling head, leaning with the wind as it climbs. */
function column(to: Small, e: Landing, c: V, t: number): void {
  const r = rng(e.seed ^ 557);
  for (let i = 0; i < 46; i++) {
    const age = t - (0.05 + i * 0.036 + 0.1 * r());
    const life = 5.5 + 4.5 * r();
    const [a, k, tone] = [i * 2.4 + r(), r() * 37, r()];
    const spread = 1 - exp(-age * 0.9);
    const head = i < 16;
    if (age < 0 || age > life) continue;
    const top = (head ? 13.5 + 5 * r() : 2.5 + 10.5 * r()) * (1 - exp(-age * (head ? 1.05 : 0.75)));
    const roll = head ? 2.7 * spread * (1 + 0.3 * sin(age * 1.3 + i)) : 0.9 + 1.3 * spread;
    const drift = 0.055 * top * age * 0.5 + 0.16 * age;
    const turn = a + age * 0.2;
    const q = add(c, [roll * cos(turn) + drift, top + 0.24 * age, roll * sin(turn) + drift * 0.24]);
    const w = (head ? 1.35 : 1) * (0.7 + 0.5 * r()) * (0.6 + 1.5 * spread + age * 0.12);
    const tint: V = tone > 0.66 ? ash : tone > 0.3 ? coal : [0.2, 0.165, 0.145];
    const alpha = 0.74 * clamp(1 - age / life) ** 0.9 * clamp(age * 5);
    to.haze(q, w, w * (0.92 + 0.25 * r()), tint, alpha, k + t * 0.23, 1.1 * clamp(1 - age * 0.95));
  }
}

function sparks(to: Small, e: Landing, c: V, t: number): void {
  const r = rng(e.seed ^ 73);
  for (let i = 0; i < 150; i++) {
    const a = i * 2.4 + r();
    const v = 4 + r() * 25;
    const d: V = [cos(a) * v * 0.8, 4 + r() * 22, sin(a) * v * 0.8];
    const life = 0.35 + 1.9 * r() * r();
    const k = r();
    if (t > life) continue;
    const path = (s: number) => add(along(c, d, (1 - exp(-s * 1.35)) * 0.74), [0, -6 * s * s, 0]);
    const head = path(t + 0.02);
    const alpha = clamp(1.4 - (t / life) * 1.4);
    const tail = path(max(0, t - 0.04 - 0.05 * k));
    to.streak(tail, head, 0.022 + 0.03 * k, alpha, STYLE.streak, 0, 0.92, i % 3 ? gold : white);
    if (i % 7 === 0) to.glow(head, max(0.16, to.pixel(head) * 2.4), orange, alpha * 0.7);
  }
}

/** Embers, floating up off the hot bowl. */
function embers(to: Small, e: Landing, c: V, t: number): void {
  const r = rng(e.seed ^ 4021);
  for (let i = 0; i < 34; i++) {
    const age = t - (0.4 + r() * 5.4);
    const life = 1 + 1.7 * r();
    const [a, d, sway] = [r() * 2 * PI, 3.6 * sqrt(r()), r() * 9];
    if (age < 0 || age > life) continue;
    const x = cos(a) * d + age * 0.5 + 0.25 * sin(age * 3 + sway);
    const q = add(c, [x, -1 + age * (1.3 + 1.4 * r()), sin(a) * d + 0.2 * sin(age * 2.3 + sway)]);
    const alpha = clamp(age * 6) * clamp(2 - (2 * age) / life);
    to.glow(q, max(0.07, to.pixel(q) * 2.6), orange, alpha * 0.8);
    to.streak(q, along(q, UP, 0.05), 0.022, alpha, STYLE.streak, 0, 0.8, gold);
  }
}

/** How many clods a landing throws, and how many of them trail smoke: `bomb` for the jet's, `shell`, `slug`. */
export const CLODS = { bomb: [190, 26], shell: [110, 18], slug: [70, 18] } as const;
