// A vehicle coming apart, and the fire and smoke it leaves: the same on the road past the yard and in a chase.
import { burst } from '../field/conflict.ts';
import { cos, max, min, sin, sm, type V } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import type { G, Point } from '../render/g.ts';

/** What a vehicle destroyed at (x, y, z) throws and burns, `age` seconds on. `seed` keeps two wrecks apart. */
export function shatter(
  g: G,
  [x, base, z]: Point,
  seed: number,
  age: number,
  time: number,
  steady: boolean,
  floor: (x: number, z: number) => number,
  sceneFire = false,
  sceneSmoke = false,
) {
  if (age < 0) return;
  if (!sceneFire && age < 1.1) burst(g, x, base + 1.25, z, 2.64, age / 1.1, time, steady ? 0.07 : 0.55);
  // Throw six heavy slivers of armour and a shorter shower of hot chips. Sample two ballistic arcs; after the second
  // contact the plate stays flat where it lies.
  for (let i = 0; i < (age < 1.95 ? 16 : 6); i++) {
    const a = seed * 0.51 + i * 2.39;
    const v = 3.4 + 2.15 * sin(a * 3.71);
    const stop = (v + Math.sqrt(v * v + 2 * 9.81 * 1.73)) / 9.81;
    const flight = min(age, stop);
    const rebound = 1.04 + 0.31 * cos(a * 2.13);
    const b = min(max(0, age - stop), (2 * rebound) / 9.81);
    const air = flight + b;
    const r = (flight + b * 0.47) * (2.88 + 1.23 * sin(a * 4));
    const u = x + cos(a) * r,
      w = z + sin(a) * r;
    const h = 1.73 + v * flight - 4.905 * flight * flight + b * (rebound - 4.905 * b);
    const hot = i >= 6;
    const d = (hot ? 0.103 * (1 - sm((age - 1.61) / 0.34)) : 0.271) + 0.04 * cos(2 * a) * (hot ? 0 : 1);
    const spin = a + air * (hot ? 20 : 9);
    const roll = sin(air * 14) * sm(h / 0.34);
    const y = floor(u, w) + 0.012 + max(0, h);
    const corner = (dx: number, dz: number): V => [
      u + d * (dx * cos(spin) - dz * sin(spin)),
      y + d * dz * roll,
      w + d * (dx * sin(spin) + dz * cos(spin)),
    ];
    const glare = age < 0.22 || (hot && age < 0.48);
    g.quad(
      corner(-1, -0.39),
      corner(0.52, -0.46),
      corner(1, 0.4),
      corner(-0.86, 0.34),
      glare ? '#ffb150' : i % 2 ? '#322927' : '#262628',
    );
  }
  // Trail smoke downwind, clear of the yard and the ring. Cohorts are
  // emitted after impact only, even when a frame skips the initial flash.
  for (let j = 0; !sceneFire && !sceneSmoke && j < 13; j++) {
    const p = ((time + seed * 0.51) * 0.32 + j / 13) % 1;
    if (p > age * 0.32) continue;
    const a = seed + 2.41 * j;
    const u = x + 0.75 * cos(a) + p * p * 6.7,
      h = base + 1.19 + p * (7 + 0.86 * sin(a)),
      w = z + 0.65 * sin(a) - p * 1.8;
    const r = (1.7 + 3.05 * p) * sm((1 - p) * 3.2) * sm(age * 6);
    g.sprite(wisp(p < 0.59 ? 4 : 1), u, h, w, r * 1.14, r);
  }
  const energy = sceneFire ? sm((45 - age) / 29) : 1;
  if (energy <= 0) return;
  const clock = steady && sceneFire ? 0 : time;
  const heat = energy * (0.9 + 0.12 * sin(clock * 7 + seed) + 0.08 * cos(clock * 11));
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + seed;
    const p = ((clock + seed * 0.51) * 1.16 + i * 0.2) % 1;
    const u = x + sin(a) * 0.88,
      w = z + cos(a) * 0.96;
    const r = (1 - p) * sm(age * 9) * heat;
    g.tri(
      [u - r * 0.43, base + 1.26, w],
      [u + r * 0.37, base + 1.26, w + 0.17],
      [u + p * 0.67, base + 1.52 + p * 1.97 * energy, w],
      i % 2 ? '#ffbe4d' : '#c44419',
    );
    g.glow(u, base + 1.64 + p * 0.42, w, 2.5 * r, '#ff5924', steady ? 0.38 : 0.91);
  }
}
