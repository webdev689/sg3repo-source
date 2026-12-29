// Resolve visible gunfire from the actual painted barrel or crystalline bore.
// The hit itself has already been tested in the room. Light is never gameplay.
import type { Assault } from '../../rules/enemies.ts';
import { lerpPoint } from '../field/kit.ts';
import { attackClock, bearing, contactTime } from '../hostiles/assaultPose.ts';
import type { G, Point } from '../render/g.ts';
import { segment } from './assaultMark.ts';
import { crystal, filament, flare, out, shards, up } from './assaultMatter.ts';
import { ahead, aimLine, clearance, delta } from './ribbon.ts';
import { clamp, cos, ease, hypot, max, pi, sin } from './shared.ts';

export function handSignal(g: G, a: Assault, muzzle: Point, tint: string, steady: boolean) {
  const { load, kick, release, elapsed, since, settle } = attackClock(a);
  const at = up(a.target, 0.1);
  const yaw = bearing(a);
  const move = a.move;
  if (move === 'grenade' || move === 'trap') {
    const trap = move === 'trap';
    const flight = clamp((load - (trap ? 0.54 : 0.47)) / (trap ? 0.46 : 0.53));
    // Keep an airborne grenade on its original path after release.
    const hand = up(out(a.origin, yaw + pi / 2, 0.25), trap ? 0.84 : 1.54);
    const p = up(lerpPoint(hand, at, flight), 4 * flight * (1 - flight) * (trap ? 0.74 : 1.89));
    if (elapsed < 0 || (trap && !a.hit && settle === 0)) {
      g.box(...p, trap ? 0.32 : 0.115, trap ? 0.1 : 0.18, trap ? 0.3 : 0.115, '#3f4943', yaw, flight * pi * 4);
      g.box(...up(p, 0.07), 0.072, 0.047, 0.072, '#f65339', yaw);
      flare(g, up(p, 0.12), 0.36, '#ff4f32', steady ? 0.7 : 0.72 + 0.26 * sin(a.age * 16), steady);
      if (trap && load === 1)
        for (let i = 0; i < 3; i++)
          g.rod(
            out(p, yaw + (i * pi * 2) / 3, 0.084),
            out(p, yaw + (i * pi * 2) / 3, 0.22, -0.058),
            0.028,
            '#9d9182',
            4,
          );
    } else if (!trap || a.hit) {
      shards(g, at, since / 0.46, a.radius, '#eb7830', steady);
      flare(g, at, trap ? 1.54 : 2.45, '#ff7826', kick, steady);
      if (!steady && kick) g.light(...at, '#ff7826', kick, 3.2, 'blast');
    }
    return;
  } else if (move === 'roll' || move === 'relocate') {
    const roll = move === 'roll',
      s = ease((load - 0.45) / 0.55);
    const p = lerpPoint(a.origin, a.path, s);
    const dust = roll ? '#bc8c63' : '#8e8675';
    shards(g, p, clamp((load - 0.4) / 0.6), roll ? 1.3 : 0.68, dust, steady);
    if (roll && load > 0.47 && load < 1) g.glow(...up(p, 0.057), 0.54, dust, 0.18);
    if (!roll && load < 1) flare(g, muzzle, 0.3, tint, 0.27, steady);
    return;
  } else if (move === 'mark') {
    if (settle) return;
    const spot = up(a.target, 1.15);
    filament(g, muzzle, spot, '#f59a46', 0.006, false);
    for (const s of [-1, 1]) {
      const l = out(spot, yaw + pi / 2, s * (0.37 - 0.18 * load));
      g.rod(up(l, -0.19), up(l, 0.19), 0.012, '#ffad55', 3);
      for (const h of [-0.19, 0.19]) g.rod(up(l, h), out(l, yaw + pi / 2, -0.09 * s, h), 0.012, '#ffcf83', 3);
    }
    flare(g, spot, 0.62, '#ffb861', 0.65 * load, steady);
    return;
  } else if (move === 'bash') {
    shards(g, up(a.target, 1), since / 0.31, 0.95, '#b4aaa1', steady);
    flare(g, muzzle, 0.45, '#ffc481', 0.35 * load * (1 - release), steady);
    return;
  } else if (move === 'breach' || move === 'salvo') {
    for (let i = 0; i < a.hits; i++) {
      const dt = a.age - contactTime(a, i);
      const p = up(segment(a, i).to, 0.22);
      const breach = move === 'breach';
      if (dt < 0 && dt > -0.31) {
        const v = 1 + dt / 0.31;
        const round = up(lerpPoint(muzzle, p, v), breach ? 0 : sin(pi * v) * 0.68);
        filament(g, lerpPoint(muzzle, round, 0.74), round, breach ? '#ffa244' : '#ffcd63', 0.025);
        flare(g, round, 0.31, '#ff9a45', 1, steady);
      }
      if (dt >= 0 && dt < 0.56) {
        flare(g, p, breach ? 1.22 : 1.91, '#ff973f', 1 - ease(dt / 0.27), steady);
        shards(g, p, dt / 0.56, a.radius, '#ff6b2f', steady, i);
        if (!steady && dt < 0.16) g.light(...p, '#ff903a', 1 - dt / 0.16, 3.1, 'blast');
      }
    }
    return;
  }
}

export function rangedFire(g: G, a: Assault, muzzle: Point, tint: string, steady: boolean) {
  const { load, since, release, elapsed, settle, kick } = attackClock(a);
  if (settle > 0) return;
  const move = a.move;
  const flicker = move === 'sweep' || move === 'pulse' || move === 'flankShot';
  const guide = up(segment(a, a.beat).to, 1.02);
  // Draw a projectile *before* each contact. The coloured chips start on
  // the arrival beat, even if the first frame shown lands midway through it.
  const projectile = move === 'pulse' || move === 'photon' || move === 'torrent';
  const left = contactTime(a, a.beat) - a.age;
  if (projectile && a.beat < a.hits && left > 0 && left < 0.164)
    flight(g, muzzle, guide, move, 1 - left / 0.164, tint, steady);
  const lead = move === 'predict';
  if (elapsed < 0) {
    const visible = ahead(g, muzzle, guide);
    const cost = lead ? 0.022 : move === 'brace' ? 0.015 : 0.01;
    if (visible) {
      const [from, to] = visible;
      aimLine(
        g,
        from,
        to,
        { width: cost, least: 0.0012, seeking: '#ffac53', edge: tint, core: '#ffd58e' },
        true,
        0,
        steady ? 0 : a.age,
      );
    }
    flare(g, muzzle, (lead ? 1.15 : 0.67) * load, tint, load, steady);
    if (move === 'flankShot' && load < 0.5) {
      for (let i = 1; i < 5; i++) {
        const p = up(lerpPoint(a.origin, a.path, 0.2 * i), 1.04);
        g.glow(...p, 0.71, '#e42c45', 0.34 * (1 - load * 2));
      }
    }
    return;
  }
  if (!a.beat) return;
  const point = up(segment(a, a.beat - 1).to, 1.02);
  const heavy = move === 'brace' || move === 'suppress';
  const lens = move === 'lance' || move === 'sweep' || move === 'flankShot';
  const power = lens ? 1 - ease((release - 0.86) / 0.14) : kick;
  flare(g, muzzle, lead ? 1.34 : heavy ? 0.96 : 0.74, tint, power, steady);
  if (!steady && power > 0.38 && clearance(g, muzzle) > 0.15)
    g.light(...muzzle, tint, power * 0.62, 2.67, flicker ? 'lattice' : 'muzzle');
  if (move === 'sweep' || move === 'flankShot' || move === 'lance') {
    const width = move === 'sweep' ? 0.066 : move === 'lance' ? 0.031 : 0.091;
    filament(g, muzzle, point, tint, width * power);
    if (move === 'lance')
      for (const side of [-1, 1])
        filament(g, up(muzzle, 0.075 * side), up(point, 0.025 * side), tint, 0.008 * power, false);
    flare(g, point, 1, tint, power, steady);
    shards(g, point, since / 0.29, 0.61, tint, steady, a.beat);
    return;
  }
  if (!power) return;
  if (projectile) {
    flare(g, point, move === 'torrent' ? 0.95 : 0.61, tint, power, steady);
    shards(g, point, since / 0.25, 0.59, tint, steady, a.beat);
  } else {
    const distance = hypot(...delta(point, muzzle));
    const tail = lead ? 1 : move === 'suppress' ? 0.45 : move === 'brace' ? 0.32 : move === 'flank' ? 0.24 : 0.16;
    // The live hitscan has reached the target immediately. Hold a short
    // tracer, then retract it from the muzzle towards the contact.
    const start = clamp((since - 0.055) / max(0.034, distance / 370) - tail);
    filament(g, lerpPoint(muzzle, point, start), point, tint, (heavy ? 0.024 : lead ? 0.018 : 0.013) * kick);
    if (lead) shards(g, point, since / 0.17, 0.6, tint, steady);
  }
}

function flight(g: G, muzzle: Point, point: Point, move: Assault['move'], u: number, tint: string, steady: boolean) {
  const tip = lerpPoint(muzzle, point, u);
  if (move === 'pulse') {
    const p = lerpPoint(muzzle, point, max(0, u - 0.15));
    crystal(g, p, tip, 0.091, tint, u * 6);
    flare(g, tip, 0.5, tint, 1, steady);
  } else if (move === 'torrent') {
    const dir = delta(point, muzzle),
      d = max(0.001, hypot(dir[0], dir[2]));
    for (let i = 0; i < 8; i++) {
      const a = (pi * i) / 4 + 4 * u;
      const r = 0.046 + 0.25 * u;
      const at = (p: Point, t: number): Point => [
        p[0] + (dir[2] * r * cos(t)) / d,
        p[1] + r * sin(t),
        p[2] - (dir[0] * r * cos(t)) / d,
      ];
      filament(g, at(tip, a), at(tip, a + pi / 4), tint, 0.018, false);
      if (i % 2) filament(g, at(lerpPoint(muzzle, point, max(0, u - 0.26)), a - 0.2), at(tip, a), tint, 0.007, false);
    }
  } else if (move === 'photon') {
    for (let i = 0; i < 3; i++) {
      const p = lerpPoint(muzzle, point, max(0, u - 0.11 * i));
      flare(g, p, 0.36 - i * 0.074, tint, 1, steady);
      filament(g, p, lerpPoint(muzzle, point, max(0, u - 0.11 * i - 0.09)), tint, 0.027 - i * 0.006);
    }
  }
}
