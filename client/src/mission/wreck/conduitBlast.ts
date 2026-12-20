// Keep the detonation seekable. The same phase time always gives the same
// fragments, even after a pause, a skipped frame or a mission restore.
import type { G } from '../render/g.ts';
import { skin } from './skins.ts';
import { wisp } from '../field/paint.ts';
import {
  abs,
  black,
  copper,
  cos,
  dark,
  edge,
  iron,
  max,
  min,
  PI,
  roomLight,
  rope,
  seed,
  sin,
  steel,
  tint,
  warm,
  type P3,
} from './kit.ts';

const fire = '#ff6922',
  ember = '#ffab41';
const clamp = (x: number) => min(1, max(0, x));

function torn(g: G) {
  const rand = seed(27862);
  // Each torn tongue has a blackened face, a folded underside and an exposed
  // edge. Keep the entire ragged lip above the pilot's jump envelope.
  for (let i = 0; i < 22; i++) {
    const x = -3.13 + i * 0.284,
      y = 3.55 + rand() * 0.36,
      z = 426.11 + rand() * 0.46;
    const tip: P3 = [x + 0.31 * rand(), y, z];
    g.tri([x, 4.02, 425.97], [x + 0.318, 4.02, 425.97], tip, tint(iron, 0.74 + rand() * 0.53));
    g.tri([x, 4.02, 425.97], [x, 4.05, 425.833], tip, dark);
    g.rod([x + 0.307, 4.02, 425.97], tip, 0.013, i % 5 === 0 ? '#ca6236' : edge, 4);
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      const x = s * 3.23,
        h = j * 0.389,
        tip: P3 = [s * (3.025 + rand() * 0.132), h + 0.49 * rand(), 426.33 + 0.198 * rand()];
      g.tri([x, h, 426.08], [x, h + 0.391, 426.08], tip, iron);
      g.tri([x, h + 0.391, 426.08], [x, h + 0.391, 426.015], tip, black);
      g.rod([x, h + 0.385, 426.08], tip, 0.011, steel, 4);
    }
    g.box(s * 3.1, 0.192, 426.413, 0.335, 0.34, 0.666, black, 0, -0.23, s * 0.182);
    rope(
      g,
      [
        [s * 3.18, 0.835, 426.12],
        [s * 3.09, 0.51, 426.43],
        [s * 3.12, 0.227, 426.833],
        [s * 2.94, 0.081, 427.04],
      ],
      0.056,
      copper,
      7,
    );
    for (let i = 0; i < 11; i++) {
      const x = s * (2.92 + 0.35 * rand()),
        d = 0.078 + rand() * 0.212;
      g.box(
        x,
        0.051,
        426.284 + rand() * 0.83,
        0.138,
        0.114,
        d,
        i % 2 ? iron : copper,
        rand() * 4,
        rand() * 0.62,
        rand() * 0.43,
      );
    }
  }
  // Fan of spall marks, burnt floor and pieces of the ceramic insulator.
  for (let i = 0; i < 58; i++) {
    const a = rand() * PI * 2,
      l = 0.21 + rand() * 1.63;
    const base: P3 = [1.73, 0.032 + i * 0.00017, 426.264];
    g.tri(
      base,
      [base[0] + cos(a) * l, base[1], base[2] + sin(a) * l * 0.74],
      [base[0] + cos(a + 0.33) * l * 0.47, base[1], base[2] + sin(a + 0.33) * l * 0.416],
      i % 4 === 1 ? dark : black,
    );
  }
  for (let i = 0; i < 51; i++) {
    const x = 2.85 - 5.63 * rand(),
      z = 425.9 + rand() * 2.15;
    g.box(
      x,
      0.033,
      z,
      0.031 + rand() * 0.106,
      0.041,
      0.052 + rand() * 0.064,
      i % 5 === 0 ? '#ab9f85' : iron,
      rand() * 5,
      rand() * 0.49,
    );
  }
  // The coupler breaks at the crown. Insulation hangs loose from the clamps.
  g.box(1.8, 3.909, 426.121, 0.66, 0.317, 0.53, black, 0, 0.105, -0.1);
  g.rod([1.8, 3.9, 426.21], [1.69, 3.659, 426.354], 0.176, copper, 9);
  for (let i = 0; i < 4; i++) {
    const a = i * 0.072;
    g.rod([1.71 + a * 0.4, 3.65 + a, 426.36 - a * 0.5], [1.72 + a * 0.4, 3.68 + a, 426.35 - a * 0.5], 0.189, iron, 9);
  }
}

function liveEnds(g: G, t: number, steady: boolean) {
  const drift = steady ? 0 : sin(t * 3.16) * 0.063;
  for (const i of [-1, 0, 1]) {
    const p: P3 = [1.44 + i * 0.214 + drift, 3.49 + i * 0.038, 426.391 + drift * 0.8];
    rope(g, [[1.703 + i * 0.089, 3.73, 426.268], [1.644 + i * 0.144, 3.575, 426.34], p], 0.036, black);
    g.rod(p, [p[0] - 0.045 + i * 0.031, p[1] - 0.063, p[2] + 0.036], 0.014, ember, 5);
  }
  g.glow(1.387, 3.49, 426.467, 0.68, fire, 0.35);
  const soot = seed(412);
  for (let i = 0; i < 14; i++) {
    const age = (t * 0.599 + soot()) % 1,
      x = 1.456 + (0.59 * soot() - 0.37) * age;
    const y = 3.417 - 4.8 * age * age;
    if (y < 0.12) continue;
    g.rod([x, y, 426.443], [x, y - 0.108 * age, 426.456], 0.005, ember, 3);
  }
}

function flames(g: G, t: number, steady: boolean) {
  const rand = seed(3398);
  for (const s of [-1, 1]) {
    const x = s * 3.028,
      z = 426.538,
      k = s === 1 ? 1 : 0.46;
    for (let i = 0; i < 8; i++) {
      const u = t * (4.25 + rand() * 3) + i * 5,
        dx = (rand() - 0.5) * 0.285;
      const y = 0.164 + k * (0.228 + rand() * 0.59) * (steady ? 1 : 1 + 0.21 * sin(u));
      const a = x + dx,
        b = z + rand() * 0.461,
        d = steady ? 0.015 : sin(u * 0.88) * 0.075;
      const root: P3 = [a, 0.168, b],
        mid: P3 = [a + d, 0.13 + y * 0.432, b + 0.013],
        tip: P3 = [a - d * 0.493, y, b - 0.017];
      rope(g, [root, mid, tip], 0.081, i % 2 ? fire : '#e44820', 5, 0.035);
      rope(
        g,
        [
          [a, 0.146, b + 0.024],
          [a + d, 0.126 + y * 0.38, b + 0.05],
          [a + d * 0.23, y * 0.777, b + 0.04],
        ],
        0.057,
        ember,
        4,
        0.043,
      );
      g.glow(a, 0.118 + y * 0.42, b, 0.56 * k, ember, 0.21);
    }
    const strength = steady ? 0.53 : 0.57 + 0.098 * sin(7.61 * t);
    g.glow(x, 0.418, z + 0.3, 1.638 * k, fire, strength);
    for (let j = 0; j < 6; j++) {
      const u = (j / 6 + t * 0.28) % 1,
        w = 0.14 + sin(u * PI) ** 0.63 * 0.835;
      g.sprite(
        wisp(u > 0.61 ? 0 : u > 0.32 ? 2 : 4),
        x + sin(u * 7 + t * 0.56) * 0.198,
        0.264 + u * 2.663,
        z + 0.191 + u * 0.377,
        w,
        w * 0.936,
      );
    }
  }
}

function fragments(g: G, age: number) {
  // Independent ballistic arcs, a short second hop, then a flat resting piece.
  const rand = seed(7736);
  for (let i = 0; i < 52; i++) {
    const plate = i < 8;
    const x = plate ? ((i % 4) - 1.5) * 1.56 : rand() * 5.65 - 2.83,
      y = plate ? (i < 4 ? 1 : 2.98) : 0.572 + rand() * 2.93;
    const width = plate ? 0.68 + rand() * 0.413 : 0.019 + rand() * 0.128,
      height = plate ? 0.807 + rand() * 0.43 : 0.092 + rand() * 0.3;
    const dstX = x * 0.476 + rand() * 1.022 - 0.511,
      dstZ = plate ? 425.486 - rand() * 2.417 : 425.05 + rand() * 3.67,
      spin = (rand() - 0.5) * 6;
    const vy = 0.535 + rand() * 2.78,
      impact = (vy + Math.sqrt(vy * vy + 19.62 * y)) / 9.81;
    const time = max(0, age - 0.035 * abs(1.8 - x)),
      flight = clamp(time / impact),
      bounce = clamp((time - impact) / 0.39);
    const h = y + vy * flight * impact - 4.905 * (flight * impact) ** 2 + 0.18 * sin(bounce * PI);
    const f = 0.88 * flight + 0.12 * bounce;
    // Fracture the same marked panels. Their painted faces finish uppermost.
    const yaw = spin * f,
      roll = spin * 0.84 * sin(PI * flight),
      pitch = -PI * 0.5 * flight - 0.158 * sin(bounce * PI);
    const point = (u: number, v: number, d: number): P3 => {
      const a = width * (u - 0.5),
        b = height * (v - 0.5);
      const dx = a * cos(roll) - b * sin(roll),
        dy = a * sin(roll) + b * cos(roll);
      const dz = dy * sin(pitch) + d * cos(pitch);
      return [
        x + (dstX - x) * f + dx * cos(yaw) + dz * sin(yaw),
        0.032 + (i % 5) * 0.009 + h + dy * cos(pitch) - d * sin(pitch),
        425.933 + (dstZ - 425.933) * f + dz * cos(yaw) - dx * sin(yaw),
      ];
    };
    const d = plate ? 0.026 : 0.013,
      cut = plate ? 0.78 : 0.21;
    const a = point(0, 1, d),
      b = point(cut, 1, d),
      c = point(1, i % 2 ? 0.24 : 0, d),
      r = point(0.032, 0.01, d);
    const p = point(0, 1, -d),
      q = point(cut, 1, -d),
      j = point(1, i % 2 ? 0.24 : 0, -d),
      k = point(0.032, 0.01, -d);
    if (plate) {
      g.tile(skin('wall', ((i % 4) + 2 * Number(i > 3)) % 4), a, b, c, r);
      g.rod(point(0.03, 0.058, d), point(0.03, 0.96, d), 0.014, steel, 4);
      g.tri(point(0.135, 0.1, d + 0.006), point(0.018, 0.783, d + 0.006), point(0.16, 0.72, d + 0.006), dark);
    } else g.quad(a, b, c, r, i % 3 === 0 ? copper : iron);
    g.quad(p, q, j, k, dark);
    g.quad(a, b, q, p, iron);
    g.quad(b, c, j, q, i % 5 === 1 ? '#975936' : edge);
    g.quad(c, r, k, j, black);
    g.quad(r, a, p, k, iron);
  }
}

function shock(g: G, age: number, steady: boolean) {
  const rand = seed(812755);
  const burst = clamp(1 - age / 0.746),
    radius = 0.286 + 2.94 * (1 - burst ** 3);
  if (burst > 0) {
    const energy = (steady ? 0.162 : 0.71) * burst;
    g.glow(1.52, 1.401, 426.54, radius * 1.92, fire, energy);
    g.glow(1.58, 1.353, 426.645, radius * 0.897, warm, energy * 1.76);
    for (let i = 0; i < 17; i++) {
      const a = i * 2.41,
        s = rand() * 0.95,
        d = radius * s;
      const x = 1.335 + cos(a) * d,
        y = 0.64 + abs(sin(a)) * d,
        z = 426.32 + rand() * d * 0.745;
      g.glow(x, y, z, 1.35 * radius ** 0.52, i % 4 === 0 ? warm : fire, energy * 0.265);
    }
  }
  // Billowing dust is pushed out along the seams before lifting from the deck.
  const smoke = seed(62251);
  for (let i = 0; i < 24; i++) {
    const x = smoke() * 5.94 - 2.97,
      v = smoke(),
      u = clamp((age - 0.028 * abs(x - 1.8)) / (1.345 + 1.599 * v));
    const rise = 1.376 + smoke() * 3.017,
      push = 0.58 + smoke() * 1.67;
    if (!u || u === 1) continue;
    const w = (0.75 + v * 1.74) * sin(PI * u) ** 0.68;
    g.sprite(
      wisp(u < 0.186 ? 3 : u < 0.5 ? 1 : 2),
      x - 0.51 * u,
      0.045 + rise * u,
      426.067 + push * (1 - (1 - u) ** 4),
      w,
      w * 0.83,
    );
  }
  const debris = seed(19137);
  for (let i = 0; i < (steady ? 47 : 123); i++) {
    const x = i % 3 ? 1.73 : debris() * 5 - 2.5,
      dx = debris() * 9 - 6.35,
      v = debris() * 6.7 - 1.29,
      dz = debris() * 4.6;
    const u = age - 0.154 * debris();
    if (u <= 0.016 || u > 1.3) continue;
    const p = (a: number): P3 => [x + dx * a, 1.25 + v * a - 4.905 * a * a, 426.23 + dz * a];
    const a = p(u);
    if (abs(a[0]) > 3.66 || a[1] < 0.062 || a[1] > 4.76) continue;
    g.rod(a, p(u - 0.016), 0.008, u > 0.61 ? fire : warm, 3);
    if (i % 2 === 1) g.glow(...a, 0.218, ember, 0.526);
  }
}

export function drawRupture(g: G, t: number, age: number, steady: boolean): void {
  g.cache('wake/conduit-torn', () => torn(g));
  if (age < 1.92) fragments(g, age);
  else g.cache('wake/conduit-settled', () => fragments(g, 1.92));
  if (age < 3) shock(g, age, steady);
  liveEnds(g, t, steady);
  flames(g, t, steady);
  if (age < 1.23)
    roomLight(g, 1.754, 1.48, 426.944, ember, (steady ? 0.7 : 2.75) * clamp(1 - age / 1.23) ** 2 + 0.418, 5.79);
  else roomLight(g, 2.907, 0.704, 426.904, fire, steady ? 0.65 : 0.67 + 0.07 * sin(t * 7), 4.8);
}
