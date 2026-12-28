import { scale, pivot, height, width } from '../../client/src/mission/crew/native.ts';
// Isolated art direction exercises. Their actors use the mission renderer and its light queue.
// Events are fixed to the first camera and game seconds so moving the eye doesn't move the fight.
import { drawBurst } from '../../client/src/mission/ordnance/burst.ts';
import { Brush, STYLE, type V } from '../../client/src/mission/ordnance/kit.ts';
import type { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import type { Camera, FieldG, Picture } from '../../client/src/mission/render/g.ts';
export type Exercise = 'fireline' | 'barrage' | 'return' | 'blackout';
// Side-on plates keep the rifle, stock and muzzle together through firing and taking a knee.
export const poses = [3, 5, 1, 7].flatMap((row) => [10, 9, 12].map((col) => [col * 96, row * 80, 96, 80] as const));
export const actors: Picture[] = [];

export function exercise(damage: FieldDamage, eye: Camera, kind: Exercise, start: number) {
  const { grade, traces } = damage;
  const a = eye.yaw,
    s = Math.sin(a),
    c = Math.cos(a);
  function at(forward: number, right: number, lift = 0): V {
    const x = eye.x + forward * s + right * c,
      z = eye.z - forward * c + right * s;
    return [x, grade(x, z) + lift, z];
  }
  if (kind === 'return') {
    const from = start - 10;
    for (let i = 0; i < 26; i++) {
      const [x, , z] = at(1 + i * 0.55, -0.95 + Math.sin(i * 0.3) * 0.37);
      traces.boot('column', x, z, a, from + i * 0.3);
      const [u, , v] = at(-1 + i * 0.91, 2.05 + Math.sin(i * 0.1) * 0.43);
      traces.tyres('recovery', u, v, a, from + i * 0.3);
    }
    const [x, , z] = at(5.6, -0.42);
    traces.mark('scorch', x, z, 1.72, from + 9, 17);
    traces.mark('rubble', x - 0.68, z + 0.1, 1.06, from + 9, 17);
    traces.mark('lattice', x + 0.35, z + 0.13, 1.28, from + 9, 17);
    const [u, , v] = at(3.4, -1.46);
    traces.mark('blood', u, v, 0.68, from + 10, 5);
  }
  let last = -1;
  return (g: FieldG, t: number, steady: boolean) => {
    if (!g.strikes || kind === 'return' || kind === 'blackout') return;
    const brush = new Brush(g.strikes);
    brush.wind = g.cam.atmosphere?.weather?.wave;
    const time = steady ? 0.38 : Math.max(0, t - start) + 0.38;
    if (kind === 'fireline') {
      for (let i = 0; i < 9; i++) {
        const near = i < 4;
        const side = i % 2 ? 1 : -1;
        const lateral = side * (i === 0 ? 2.06 : i === 1 ? 3.84 : 1.26 + ((i * 11) % 7) * 0.63);
        const depth = 5.3 + i * 2.84;
        const [x, y, z] = at(depth, lateral);
        const phase = (time * 1.4 + i * 0.347 + 0.56) % 1;
        const kneel = i === 1 || i === 4 || i === 6;
        const firing = !kneel && phase < 0.245 && !steady;
        const picture = actors[(near ? 0 : 6) + (side > 0 ? 3 : 0) + (kneel ? 2 : firing && phase < 0.09 ? 1 : 0)];
        if (picture) {
          const bottom = y + (pivot[1] - height + 1) * scale;
          const rise = (u: number, v: number) => grade(u, v) - y;
          g.contact(x, y + 0.022, z, 21 * scale, 0.29, 1, [picture, pivot[0], pivot[1]], rise);
          g.cast(picture, x, bottom, z, width * scale, height * scale);
          g.sprite(picture, x, bottom, z, width * scale, height * scale, y + 0.026);
        }
        if (firing) {
          const aim = at(depth + (near ? 0.51 : -0.51), lateral - 0.68 * side);
          const muzzle: V = [aim[0], y + 1.43, aim[2]];
          const tint: V = near ? [1, 0.64, 0.24] : [0.47, 0.76, 1];
          g.light(...muzzle, near ? 0xffb956 : 0x8acfff, 1.6 * (1 - phase / 0.245), 10, 'muzzle');
          brush.glow(muzzle, 0.34, tint, 0.47);
          if (phase < 0.15)
            brush.streak(
              muzzle,
              at(near ? 24 + i * 2.9 : 4.2, -side * (1.8 + i * 0.19), 1.2),
              0.013,
              0.86,
              STYLE.streak,
              i,
              1,
              tint,
            );
        }
      }
    }
    const salvo = kind === 'barrage',
      cycle = salvo ? 6.6 : 5;
    const shots = salvo ? 5 : 1;
    for (let i = 0; i < shots; i++) {
      const minute = Math.floor((time - i * 0.67) / cycle);
      const age = time - i * 0.67 - minute * cycle;
      const p = at(salvo ? 14 + i * 5.3 : 12.6, salvo ? [2, -7, 13, -4, 5][i]! : 1.56, 0.21);
      if (age > cycle - 0.46 && salvo && !steady) {
        const v = (cycle - age) * 146;
        brush.streak(
          [p[0] + v * 0.12, p[1] + v, p[2]],
          [p[0] + v * 0.12 + 2, p[1] + v + 17, p[2]],
          0.11,
          0.98,
          STYLE.streak,
          i,
          1,
          [1, 0.65, 0.29],
        );
      }
      if (age >= 3.62 || minute < 0) continue;
      if (minute * shots + i > last) {
        traces.mark('scorch', p[0], p[2], salvo ? 2.66 : 1.64, t, 817 + i);
        traces.mark('rubble', p[0], p[2], 1.13, t, 319 + i);
        last = minute * shots + i;
      }
      drawBurst(brush, grade, p, salvo ? 1.85 : 1.16, 832 + i, age);
      if (age < 1.5) g.light(p[0], p[1] + 1.5, p[2], 0xff8739, 1.9 * Math.exp(-2.23 * age), salvo ? 23 : 16, 'blast');
    }
  };
}
