import { drawBurst } from '../../client/src/mission/ordnance/burst.ts';
import { Brush, STYLE, clamp, type V } from '../../client/src/mission/ordnance/kit.ts';
import type { FieldG } from '../../client/src/mission/render/g.ts';
import type { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import type { Axes } from './substation.ts';
import type { skirmish } from './skirmish.ts';
type Sim = ReturnType<typeof skirmish>;

export function afterFire(a: Axes, damage: FieldDamage) {
  const { traces, grade } = damage;
  let stamped = -1,
    foot = -1,
    cut = Infinity;
  const fires: { p: V; start: number }[] = [];
  function advance(sim: Sim, player: { x: number; z: number; yaw: number }, t: number) {
    if (!sim.power && cut === Infinity) cut = t;
    if (t >= foot) {
      foot = t + 0.08;
      const p = a.anchor(player.x, player.z);
      traces.boot('vessel', p.x, p.z, a.origin.yaw + player.yaw, t);
      for (const u of sim.units) {
        if (u.hp <= 0 || Math.abs(u.speed) < 0.08) continue;
        const q = a.anchor(u.x, u.z);
        if (u.kind === 'rifle') traces.boot(u.id, q.x, q.z, a.origin.yaw + u.yaw, t);
        else traces.tyres(u.id, q.x, q.z, a.origin.yaw + u.yaw, t, Infinity, u.speed < 0);
      }
    }
    let last = stamped;
    for (const impact of sim.impacts) {
      if (impact.id <= stamped) continue;
      last = Math.max(last, impact.id);
      const { kind, x, z, id, age } = impact,
        p = a.point(x, z),
        born = t - age;
      if (kind === 'blast' || kind === 'wreck' || kind === 'cut') {
        const radius = kind === 'cut' ? 0.74 : kind === 'blast' ? 1.51 : 2.81;
        traces.mark('scorch', p[0], p[2], radius, born, id);
        traces.mark('rubble', p[0], p[2], radius * 0.73, born, id + 8);
        if (kind === 'wreck') {
          fires.push({ p, start: born });
          if (fires.length > 8) fires.shift();
        }
      } else if (kind === 'spark' && impact.y < p[1] + 0.35) traces.mark('scorch', p[0], p[2], 0.12, born, id);
    }
    stamped = last;
  }
  function draw(g: FieldG, sim: Sim, t: number, rain: number, steady: boolean, r4: boolean) {
    if (!g.strikes) return;
    const b = new Brush(g.strikes);
    const tier = g.cam.visualTier ?? 2;
    b.wind = g.cam.atmosphere?.weather?.wave;
    let busy = 0;
    for (const h of sim.impacts) {
      const { age, kind, x, z } = h;
      if (age > 2.8 || kind === 'blood') continue;
      const p = a.point(x, z, h.y);
      if (kind === 'spark' || kind === 'cut') {
        if (age > 0.16 || steady) continue;
        const c: V = kind === 'cut' ? [0.66, 0.86, 1] : [1, 0.65, 0.26];
        b.glow(p, 0.16, c, 1 - age / 0.16);
        for (let i = 0; i < 2 + tier; i++) {
          const dir = 2.47 * i + h.id,
            span = age * (2 + (i % 3));
          const q = (r: number): V => [p[0] + Math.sin(dir) * r, p[1] + r * (0.82 - 0.9 * r), p[2] + Math.cos(dir) * r];
          b.streak(q(span), q(span + 0.14), 0.013, 0.75, STYLE.streak, h.id, 1, c);
        }
      } else {
        if (busy++ < tier + 2) drawBurst(b, grade, p, kind === 'wreck' ? 1.51 : 0.73, h.id, age);
        if (age < 1.2 && !steady)
          g.light(p[0], p[1] + 0.84, p[2], 0xff9347, 1.77 * Math.exp(-3.22 * age), kind === 'wreck' ? 21 : 11, 'blast');
      }
    }
    if (!r4) return;
    for (const { p, start } of fires) {
      const age = t - start;
      if (age > 170) continue;
      const flicker = steady ? 1 : 1 + 0.1 * Math.sin(t * 27) + 0.08 * Math.cos(t * 17);
      if (age < 32) g.light(p[0], p[1] + 1.28, p[2], 0xff791d, 0.88 * flicker * clamp((32 - age) * 0.07), 11, 'muzzle');
      const n = 3 + 2 * tier;
      for (let i = 0; i < n; i++) {
        const u = ((steady ? 0.58 : age * 0.118) + i / n) % 1;
        if (u * 8.5 > age) continue;
        const w = 0.94 + 2.83 * u;
        const side = Math.sin(3.7 * i + start) * 0.43;
        b.haze(
          [p[0] + side + u * u * 5.8, p[1] + 1.65 + 8.3 * u, p[2] + u * 0.58 - side],
          w,
          w * 1.36,
          [0.14 + 0.17 * u, 0.145 + 0.2 * u, 0.155 + 0.22 * u],
          0.82 * (1 - u) * clamp(1 - age / 150),
          i + 32,
          0.46 * clamp(1 - age / 34) * (1 - u) ** 3,
          STYLE.smoke,
        );
      }
    }
    if (steady || tier === 0) return;
    // Ankle-high veils sit in the ditches. Particle ages are world time, never a function of refresh.
    const wind = t * 0.45;
    for (let i = 0; i < 4 * tier; i++) {
      const z = ((i * 7.77 + wind) % 63) - 6,
        x = (i % 2 === 0 ? -1 : 1) * (6.9 + Math.sin(i + wind * 0.53));
      const p = a.point(x, z);
      b.haze(
        [p[0], p[1] + 0.44, p[2]],
        4.1,
        0.84,
        [0.55, 0.62, 0.61],
        (0.04 + 0.15 * rain) * clamp((z + 6) * 0.12) * clamp((57 - z) * 0.12),
        37 + i,
        0.42,
      );
    }
    // Small strips of leaf litter blow across the verge.
    for (let i = 0; i < 9 * tier; i++) {
      const life = (t * 0.19 + i * 0.3217) % 1;
      const z = ((i * 17.16) % 48) + life * 3.7;
      const x = life * 15 - 7.5,
        y = a.ground(x, z) + 0.2 + Math.sin(life * Math.PI) * (0.4 + 0.7 * Math.sin(8 * t + i) ** 2);
      const p = a.point(x, z, y),
        tilt = Math.sin(i + t * 6) * 0.071;
      g.tri(
        p,
        [p[0] + 0.113, p[1] + tilt, p[2]],
        [p[0] + 0.042, p[1] + 0.043, p[2] + 0.048],
        i % 3 ? 0x83734b : 0xc89748,
      );
    }
  }
  return { advance, draw, elapsed: (t: number) => t - cut };
}
