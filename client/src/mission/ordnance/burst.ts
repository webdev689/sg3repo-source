// A grenade's burst, and a tank shell's, which is larger: a white centre that breaks into an orange curtain and tongues
// of flame, a low ring of dust run out along the ground, sparks, and dark lobes of smoke that lift off the place.
import type { Floor } from './debris.ts';
import { add, along, type Brush, clamp, cos, exp, max, min, PI, rng, sin, STYLE, TONE, UP, type V } from './kit.ts';

const { white, gold, orange, dirt, sand, ochre, ash, coal } = TONE;

/** How long one is seen for. */
export const BURST = 3.62;
/** How large a grenade's is, and a tank shell's. */
export const [GRENADE, SHELL] = [1.5, 2.36];

/** The burst of `size` at `point`, `t` seconds after it went off. */
export function drawBurst(brush: Brush, floor: Floor, point: V, size: number, seed: number, t: number): void {
  const c = along(point, UP, 0.13);
  const grow = 1 - exp(-t * 5.3);
  const hot = clamp(1 - t / 0.39);
  ring(brush, floor, point, size, seed, t);
  lobes(brush, c, size, seed, t, grow, hot);
  if (t < 0.46) core(brush, along(c, UP, 0.19 + size * 0.34 * grow), size, seed, t, grow, hot);
  if (t < 0.48) fans(brush, c, size, seed, t, grow);
  if (t < 1.12) sparks(brush, c, seed, t);
}

/** Dust run out along the ground: short steep walls, their tops tilted back toward the middle. */
function ring(brush: Brush, floor: Floor, c: V, size: number, seed: number, t: number): void {
  if (t > 0.84) return;
  const rand = rng(seed ^ 433);
  const grow = 1 - exp(-t * 3.8);
  const extent = size * (0.25 + 3 * grow);
  const [fade, heat] = [clamp((0.84 - t) * 1.55), clamp(1 - t / 0.38)];
  for (let j = 0; j < 41; j++) {
    const a = ((j + 0.31 * rand()) * PI * 2) / 41;
    const [out, cross] = [cos(a), sin(a)];
    const d = extent * (0.97 + rand() * 0.058);
    const [x, z] = [c[0] + d * out, c[2] + d * cross];
    const rise = 0.109 + (0.15 + 0.39 * rand()) * grow;
    const base = min(c[1] + 0.22, floor(x, z) + 0.14);
    const alpha = clamp(1.5 - max(0, c[1] - base) * 0.42) * fade;
    const w = extent * (0.075 + 0.024 * rand());
    const [grain, k, wide] = [rand() * 39, rand(), (0.31 + 0.47 * rand()) * (0.62 + grow)];
    if (alpha < 0.02) continue;
    const wall: V = [x, base + rise * 0.54, z];
    const lean: V = [-0.25 * out, rise, -0.25 * cross];
    brush.quad(wall, [-cross * w, 0, out * w], lean, ochre, (0.42 + k * 0.36) * alpha, STYLE.shock, grain, heat * 0.68);
    if (j % 4 === 2) continue;
    const wake: V = [x - 0.51 * out, base + rise * 0.51, z - 0.51 * cross];
    brush.haze(wake, wide * 1.37, wide * 0.59, k > 0.66 ? dirt : sand, 0.55 * alpha, grain + t * 0.45, heat * 0.5);
  }
}

/** Smoke lifting off it, and the tongues of flame between the pieces it threw. */
function lobes(brush: Brush, c: V, size: number, seed: number, t: number, grow: number, hot: number): void {
  const rand = rng(seed * 17 + 319);
  const wind = brush.wind;
  const dx = wind?.[0] ?? 0.94,
    dz = wind?.[1] ?? 0.22;
  for (let i = 0; i < 13; i++) {
    const a = (i + 0.47 * rand()) * 2.4;
    const out = size * (0.25 + 0.69 * rand()) * grow;
    const lift = size * (0.28 + 1.13 * rand()) * grow + t * (0.49 + 0.69 * rand());
    const [tall, w] = [0.76 + 0.54 * rand(), size * (0.166 + 0.25 * rand()) * (0.47 + grow + t * 0.28)];
    const [k, life] = [rand() * 37, 2.21 + rand() * 1.37];
    // The low skirt breaks into rising, wind-sheared lobes. The highest ones catch the most wind.
    const drift = wind ? t * grow * (0.45 + (0.38 * lift) / size) : t;
    const q = add(c, [out * cos(a) + dx * drift, lift, out * sin(a) + dz * drift]);
    brush.haze(q, w, w * tall, i % 3 ? coal : ash, 0.49 * clamp(1 - t / life) ** 1.5, k + t * 0.51, hot * 0.55);
  }
  if (t >= 1.4) return;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4 + 0.39 * rand();
    const out = size * (0.13 + 0.66 * rand()) * (0.19 + grow);
    const heat = clamp(1 - t / (0.29 + rand() * 0.52));
    const lift = size * (0.28 + 0.86 * rand()) * (0.18 + grow);
    const q = add(c, [out * cos(a) + (wind ? dx : 1) * 0.27 * t, lift, out * sin(a) + (wind ? dz : 0) * 0.27 * t]);
    const w = size * (0.22 + 0.35 * rand()) * (0.52 + 0.72 * grow);
    const [k, tall] = [rand() * 41, 0.95 + rand() * 0.48];
    if (heat > 0) brush.haze(q, w, w * tall, white, clamp(1.59 * heat), k + t * 2.31, 0.24 + heat * 1.08, STYLE.fire);
    if (t <= 0.21) continue;
    const alpha = 0.44 * clamp((t - 0.21) * 4) * clamp((1.4 - t) * 0.9);
    brush.haze(q, w * 1.19, w * tall, ash, alpha, k + t * 0.7, 0.69 * heat);
  }
}

function core(brush: Brush, at: V, size: number, seed: number, t: number, grow: number, hot: number): void {
  const light = clamp(1 - t / 0.175);
  brush.glow(at, size * (1.53 + 0.74 * grow), orange, 0.95 * hot);
  brush.glow(at, size * 0.83, gold, 0.91 * hot);
  const wide = size * (0.63 + 0.53 * grow);
  const heat = 1.55 * light + 0.73;
  brush.haze(at, wide, wide * 0.94, white, 0.99 * clamp(1.42 - t * 5.26), (seed % 35) + t * 2, heat, STYLE.fire);
  if (light > 0) brush.glow(at, size * 0.69, white, light);
}

/** Unequal fans of flame, venting round the first push of it. */
function fans(brush: Brush, c: V, size: number, seed: number, t: number, grow: number): void {
  const rand = rng(seed ^ 251);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + rand() * 0.47;
    const long = size * (0.82 + rand() * 1.09) * (0.39 + 0.69 * (1 - exp(-t * 22)));
    const up = i % 4 === 0;
    const out = (up ? 0.25 : 0.96) * long;
    const q: V = [cos(a) * out, (0.19 + rand() * 0.76 + (up ? 0.54 : 0)) * long, sin(a) * out];
    const heat = clamp(1 - t / (0.22 + rand() * 0.25));
    const width = size * (0.09 + 0.15 * rand()) * (0.7 + grow * 0.73);
    const grain = rand() * 48 + t * 2.5;
    const from = along(c, q, grow * 0.28);
    brush.streak(from, add(c, q), width, clamp(heat * 1.65), STYLE.jet, grain, 0.48 + 0.72 * heat, white);
  }
}

function sparks(brush: Brush, c: V, seed: number, t: number): void {
  const rand = rng(seed ^ 73);
  for (let i = 0; i < 68; i++) {
    const a = i * 2.4 + rand();
    const v = 2.32 + rand() * 13.3;
    const d: V = [cos(a) * v, 1.55 + rand() * 10.09, sin(a) * v];
    const [life, k] = [0.22 + 0.83 * rand(), rand()];
    if (t > life) continue;
    const path = (s: number) => add(along(c, d, (1 - exp(-s * 1.45)) * 0.69), [0, -6.35 * s * s, 0]);
    const head = path(t + 0.026);
    const alpha = clamp(1.36 - (t / life) * 1.36);
    const tail = path(max(0, t - 0.04 - 0.036 * k));
    brush.streak(tail, head, 0.015 + 0.016 * k, alpha, STYLE.streak, 0, 0.92, i % 2 ? white : gold);
    if (i % 6 === 0) brush.glow(head, max(0.11, brush.pixel(head) * 2.4), orange, alpha * 0.68);
  }
}
