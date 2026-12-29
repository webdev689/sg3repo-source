// Draw on both sides of a battle, independently of whether the actor itself
// is on screen. A lock or a mine can still be directly in front of the camera.
import type { Assault, AttackName } from '../../rules/enemies.ts';
import { lerpPoint } from '../field/kit.ts';
import { attackClock, bearing, contactTime } from '../hostiles/assaultPose.ts';
import type { G, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { handSignal, rangedFire } from './assaultFire.ts';
import { flat, markAttack, ring, segment, type Floor } from './assaultMark.ts';
import { claw, crystal, filament, flare, lash, out, shards, up } from './assaultMatter.ts';
import { clearance } from './ribbon.ts';
import { clamp, ease, max, min, pi, sin, stature } from './shared.ts';

const inks = {
  bite: '#ff743e',
  pounce: '#fd923c',
  rake: '#ffc26e',
  latch: '#f35947',
  ambush: '#ffb34e',
  swipe: '#ff6548',
  flurry: '#ef7358',
  slam: '#f27d45',
  grab: '#e45454',
  charge: '#ffbc73',
  desperation: '#de3443',
  sweep: '#fa733b',
  pulse: '#ffb36c',
  eruption: '#ffc966',
  discharge: '#ef52ac',
  flankShot: '#f53838',
  throw: '#ff8944',
  stomp: '#ff7332',
  debris: '#f59751',
  chainRush: '#42cdd8',
  wallRebound: '#74d6fd',
  execution: '#a3f3ed',
  tendril: '#f8496d',
  detonate: '#ff4b4b',
  corruption: '#d34773',
  order: '#db91ff',
  barrage: '#bc7af3',
  guard: '#918aff',
  whip: '#e75048',
  hatch: '#ffa153',
  rupture: '#e8b44c',
  grenade: '#f5b855',
  advance: '#ffd07a',
  flank: '#f2954c',
  roll: '#b89683',
  suppress: '#ff9248',
  brace: '#fdba72',
  bash: '#e88740',
  breach: '#ff7e46',
  relocate: '#967f72',
  mark: '#faa051',
  predict: '#ff5a4a',
  trap: '#ff4131',
  photon: '#ff3639',
  torrent: '#51b9ef',
  lance: '#58ffc0',
  salvo: '#ffbf68',
} satisfies Record<AttackName, string>;

/** Travel ends on a contact, including a subsequent salvo or an earlier corpse. */
function rain(g: G, a: Assault, tip: Point, tint: string, steady: boolean) {
  for (let i = 0; i < a.hits; i++) {
    const at = segment(a, i).to;
    const dt = a.age - contactTime(a, i);
    if (dt < -0.85 || dt > 0.72) continue;
    const w = clamp(1 + dt / 0.85),
      rise = clamp(dt / 0.72);
    if (a.move === 'debris') {
      const p = up(lerpPoint(tip, at, w), 2.26 * sin(pi * w));
      if (dt < 0) {
        g.box(...p, 0.42, 0.28, 0.37, '#6d5a4e', w * 6, w * 8);
        g.rod(p, out(p, pi * w, 0.33, 0.09), 0.11, '#4c4243', 5);
        flare(g, p, 0.71, tint, 0.42, steady);
      }
    } else if (a.move === 'barrage') {
      if (dt < 0) {
        const p = up(at, 6 * (1 - w * w));
        crystal(g, up(p, 1.27), p, 0.14, tint, i);
        filament(g, up(p, 2.05), p, tint, 0.028);
        flare(g, p, 0.58, tint, 0.84, steady);
      }
    } else if (a.move === 'detonate') {
      if (dt < 0) {
        filament(g, tip, up(at, 0.13), tint, 0.006 + 0.021 * w);
        for (let j = 0; j < 4; j++) flare(g, out(at, (j * pi) / 2, 0.52 * (1 - w), 0.19), 0.42, tint, w, steady);
      }
    } else {
      for (let j = 0; j < 6; j++) {
        const yaw = i + (j * pi) / 3;
        const base = out(at, yaw, 0.46 * a.radius);
        const v = dt < 0 ? 0.11 * w : 0.11 + 0.89 * sin(pi * Math.sqrt(rise));
        crystal(g, base, out(base, yaw, 0.33 * v, (j % 2 ? 1.6 : 1.01) * v), 0.15 * v, tint, yaw);
      }
    }
    if (dt >= 0) {
      shards(g, at, rise, a.radius, tint, steady, i);
      flare(g, up(at, 0.18), 1.45, tint, 1 - ease(rise * 2), steady);
    }
  }
}

function drawCast(g: G, a: Assault, source: Point, socket: Point, floor: Floor, tint: string, steady: boolean) {
  const { load, kick, elapsed, since, settle, sustain, release } = attackClock(a);
  const index = max(0, a.beat - 1);
  const { from, to } = segment(a, index);
  const move = a.move,
    yaw = bearing(a),
    r = a.radius;
  const hit = up(to, 0.13);
  switch (move) {
    case 'bite':
    case 'swipe':
    case 'flurry':
    case 'desperation':
    case 'rake': {
      const small = move === 'bite' || move === 'rake';
      const point = up(source, small ? 0.39 : 1.24);
      const t = (a.beat ? since : elapsed) + 0.12;
      const angle = move === 'rake' ? yaw + pi / 2 : yaw;
      const side = index % 2 ? -1 : 1;
      const length = move === 'rake' ? 0.83 : small ? 0.62 : move === 'flurry' ? 1.42 : 1.09;
      const height = move === 'desperation' ? 1.65 : move === 'flurry' ? 0.21 : small ? 0.28 : 0.67;
      for (let i = 0; i < (small ? 2 : 3); i++) {
        const hue = i === 0 ? tint : '#ec9d6c';
        claw(g, up(point, -0.071 * i), angle, length - i * 0.044, (t - i * 0.014) / 0.29, height, hue, side);
      }
      if (move === 'bite') claw(g, point, yaw, 0.63, t / 0.29, -0.19, tint, -1);
      if (move === 'desperation') shards(g, point, since / 0.46, 1.16, tint, steady);
      break;
    }
    case 'pounce':
    case 'ambush':
    case 'execution':
    case 'slam': {
      const slam = move === 'slam',
        tall = move === 'execution',
        fall = move === 'ambush';
      if (load > 0.51 && load < 1) {
        const progress = ease((load - 0.51) / 0.49);
        const landing = up(to, 0.08);
        if (fall || slam) {
          const p = up(landing, (fall ? 2.61 : 1.38) * (1 - progress));
          for (const s of [-1, 1]) filament(g, p, out(p, yaw + (s * pi) / 2, 0.21, 0.25), tint, 0.016);
        } else {
          for (const s of [-1, 1]) {
            const wing = out(source, yaw + (s * pi) / 2, tall ? 1.31 : 0.31, tall ? 1.12 : 0.36);
            filament(g, out(wing, yaw, -progress * (tall ? 1.24 : 0.58), 0.19), wing, tint, 0.019);
          }
        }
      }
      if (kick) ring(g, hit, r * (1 - kick), tint, floor, 0, pi * 2, tall ? 0.18 : 0.079);
      shards(g, hit, since / (tall ? 0.66 : 0.36), r, tint, steady);
      flare(g, hit, tall ? 2.4 : slam ? 1.23 : 0.7, tint, kick, steady);
      break;
    }
    case 'whip':
    case 'tendril':
    case 'grab':
    case 'latch':
    case 'throw': {
      const grip = a.held ? 1 : 1 - ease(elapsed / 0.32);
      const u = ease((load - 0.65) / 0.35) * grip;
      const center = up(a.target, move === 'latch' ? 0.57 : move === 'throw' ? 1 + sin(pi * release) * 0.68 : 1);
      if (u > 0) {
        const reach = move === 'tendril' || move === 'whip';
        if (reach) lash(g, socket, center, yaw, u, a.age, move === 'whip' ? 0.83 : 1.34, tint);
        else
          for (const side of [-1, 1]) {
            const high = move === 'throw' ? 1.76 : move === 'latch' ? 0.48 : 1.27;
            const p = out(source, yaw + (side * pi) / 2, high * 0.29, high);
            const q = out(center, yaw + (side * pi) / 2, 0.26);
            lash(g, p, q, yaw, u, a.age + side * 0.9, high * 0.54, tint);
          }
      }
      if (a.held) {
        for (let i = 0; i < 4; i++) {
          const p = out(center, (i * pi) / 2, 0.34, 0.15);
          crystal(g, p, out(p, (i * pi) / 2, -0.22, 0.21), 0.058, tint, i);
        }
      }
      break;
    }
    case 'charge':
    case 'chainRush':
    case 'wallRebound': {
      const heading = Math.atan2(to[0] - from[0], to[2] - from[2]);
      const horn = move === 'charge' ? 0.41 : 1.24;
      for (const s of [-1, 1]) {
        const edge = out(source, heading + (s * pi) / 2, horn, 0.74);
        filament(g, edge, out(edge, heading, -1.45 * sustain, 0.21), tint, 0.024 * sustain);
        if (move === 'chainRush') claw(g, up(source, 0.76), heading, 1.68, (since + 0.08) / 0.39, 0.83, tint, s);
      }
      if (move === 'wallRebound') shards(g, up(a.lanes[0] ?? a.target, 0.55), elapsed / 0.6, 2.15, tint, steady);
      shards(g, source, since / 0.46, horn, tint, steady);
      break;
    }
    case 'discharge':
    case 'stomp':
    case 'rupture': {
      const u = clamp(elapsed / 0.31);
      if (!u || u >= 1) break;
      ring(g, from, r * Math.sqrt(u), tint, floor, 0, pi * 2, 0.17 * (1 - u));
      if (move === 'discharge') {
        for (let i = 0; i < 9; i++)
          filament(g, socket, out(from, (i * pi * 2) / 9, r * u, 0.53), tint, 0.019 * (1 - u));
      } else if (move === 'rupture') {
        for (let i = 0; i < 9; i++) {
          const p = out(from, (i * pi * 2) / 9, r * u, 0.12 + 1.28 * sin(pi * u));
          flare(g, p, 0.45, tint, 0.79, steady);
        }
      } else {
        for (let i = 0; i < 7; i++) {
          const p = out(from, (i * pi * 2) / 7, r * u, 0.04);
          crystal(g, p, up(p, 0.51 * sin(pi * u)), 0.15, tint, i);
        }
      }
      shards(g, from, u, r, tint, steady);
      break;
    }
    case 'eruption':
    case 'detonate':
    case 'barrage':
    case 'debris':
      rain(g, a, socket, tint, steady);
      break;
    case 'corruption': {
      if (elapsed < 0) lash(g, socket, to, yaw, ease(load), a.age, 0.76, tint);
      else if (settle === 0) {
        for (let i = 0; i < 12; i++) {
          const angle = (i * pi) / 6;
          const p = out(to, angle, r * (0.65 + 0.29 * release), 0.04);
          const q = out(to, angle + pi / 6, r * (0.65 + 0.29 * release), 0.04);
          g.tri(up(to, 0.055), p, q, i % 2 ? '#7a1c40' : '#58162b');
          const bud = lerpPoint(to, p, 0.72),
            rise = 0.22 + 0.12 * sin(6 * a.age + i);
          crystal(g, bud, up(bud, rise), 0.1, tint, i);
        }
      }
      break;
    }
    case 'order':
      if (sustain > 0) {
        for (let i = 0; i < 3; i++)
          ring(
            g,
            from,
            r * clamp((load - 0.81 + i * 0.14 + 0.7 * release) / 0.99),
            tint,
            floor,
            yaw - pi / 3,
            (pi * 2) / 3,
          );
        flare(g, socket, 1.12, tint, sustain, steady);
      }
      break;
    case 'guard':
      for (let i = -3; i <= 3; i++) {
        const p = out(source, yaw + i * 0.32, 2.1);
        crystal(g, p, up(p, sustain * (2.69 - 0.28 * Math.abs(i))), 0.24 * sustain, tint, i);
      }
      break;
    case 'hatch':
      for (let i = 0; i < 6; i++) {
        const p = out(source, (i * pi) / 3, 0.57, 1.2);
        crystal(g, p, out(p, (i * pi) / 3, 0.34 * sustain, 0.51 * sustain), 0.11 * sustain, tint, i);
      }
      shards(g, socket, since / 0.51, 1.56, tint, steady);
      break;
    case 'grenade':
    case 'trap':
    case 'roll':
    case 'relocate':
    case 'mark':
    case 'bash':
    case 'breach':
    case 'salvo':
      handSignal(g, a, socket, tint, steady);
      break;
    case 'pulse':
    case 'sweep':
    case 'flankShot':
    case 'advance':
    case 'flank':
    case 'suppress':
    case 'brace':
    case 'predict':
    case 'photon':
    case 'torrent':
    case 'lance':
      rangedFire(g, a, socket, tint, steady);
      break;
  }
}

export function drawAssault(g: G, e: Host, steady: boolean, floor: Floor = flat, muzzle?: Point) {
  const a = e.assault;
  if (!a || e.hp <= 0 || e.t < 0 || a.age < 0 || a.age >= a.end) return;
  const tint = inks[a.move];
  const body: Point = [e.x, e.lift ?? a.origin[1], e.z];
  const high = e.flicker
    ? 0.93 * stature(e)
    : e.kind === 'soldier'
      ? 1.438
      : e.kind === 'nest'
        ? 1.32
        : e.kind === 'bulwark'
          ? 2.15
          : e.kind === 'husk'
            ? 1.17
            : 0.41;
  const socket = muzzle ?? up(body, high);
  markAttack(g, a, floor);
  if (a.age < a.wind && clearance(g, socket) > 0.06) {
    const intensity = ease(a.age / max(0.01, a.wind));
    flare(g, socket, min(1.2, 0.44 * high), tint, 0.24 + 0.57 * intensity, steady);
  }
  drawCast(g, a, body, socket, floor, tint, steady);
}
