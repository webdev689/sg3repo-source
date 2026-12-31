// Stargrim Flicker V3, src/stage.cjs. The rig supplies the painted sockets.
// Everything outside the cell is geometry in the wreck's depth buffer.
import { facing, sideFrom } from '../field/fronts.ts';
import { lerpPoint } from '../field/kit.ts';
import { flickerPose } from '../hostiles/assaultPose.ts';
import { flickerFrame } from '../hostiles/flickerArt.ts';
import { Hostiles } from '../hostiles/hostiles.ts';
import type { G, Picture, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { field } from './frame.ts';
import { groundDig, sloping, under } from './level.ts';
import { ahead, aimLine, along, clearance, delta, dot, eye, normal, ribbon, right, type AimInk } from './ribbon.ts';
import { clamp, cos, ease, enemySize, hypot, max, min, pi, sin, stature } from './shared.ts';
import { flickerGround } from './trauma.ts';

type Flicker = NonNullable<Host['flicker']>;
type Socket = readonly [number, number];
type Stagger = (e: Host, y: number, raw: Picture) => { x: number; y: number; z: number; picture: Picture };

// A 96 px Husk padded to 160 × 112, still at the native pixel scale.
const native = enemySize.husk / 96;
// The host being drawn sets it: a Miniboss and all its light stand larger.
let unit = native;
const up: Point = [0, 1, 0];
const radial = (angle: number, axis: Point): Point => [axis[0] * cos(angle), sin(angle), axis[2] * cos(angle)];

// V3 pixel.cjs, reset per effect so skipped frames and replay seeks agree.
function rng(seed: number) {
  return () => {
    let a = (seed = (seed + 0x6d2b79f5) >>> 0);
    a = Math.imul(a ^ (a >>> 15), a | 1);
    a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  };
}

function streak(g: G, p: Point, q: Point, color: string, width = 0.009) {
  ribbon(g, p, q, normal(g, p, q), -width, width, color);
}

// A hot leading edge and a darker split face, as on the crown.
function facet(g: G, p: Point, dir: Point, w: number, hot: boolean) {
  const base = along(p, dir, -0.29 * w),
    tip = along(p, dir, w),
    n = normal(g, base, tip);
  g.tri(base, along(base, n, w * 0.21), tip, hot ? '#ffe1a0' : '#93243b');
  g.tri(base, along(base, n, -w * 0.21), tip, hot ? '#ff8653' : '#d6383b');
  ribbon(g, base, tip, n, -w * 0.054, w * 0.054, hot ? '#fff6be' : '#ff975b');
}

function fracture(g: G, at: Point, u: number, wind: Point) {
  const random = rng(1174),
    axis = right(g.cam.yaw);
  for (let i = 0; i < 23; i++) {
    const k = clamp((u - random() * 0.18) * 1.19),
      a = i * 2.4;
    const h = (3 + random() * 16) * unit * 4 * k * (1 - k),
      size = unit * (0.48 + random() * 2.21) * (1 - k * 0.66);
    if (k <= 0 || k >= 1) continue;
    const p = along(at, wind, unit * 5 * k);
    facet(
      g,
      [p[0] + cos(a) * 21 * unit * k, p[1] + h, p[2] + sin(a) * 21 * unit * k],
      radial(a + k * 5.67, axis),
      size,
      k < 0.31,
    );
  }
}

function shift(g: G, f: Flicker, body: Point, u: number, steady: boolean) {
  if (!f.shift) return;
  const { from, to } = f.shift;
  const d = delta(to, from),
    distance = hypot(...d);
  if (distance < 0.001) return;
  const dir: Point = [d[0] / distance, d[1] / distance, d[2] / distance];
  const rise = ease((u - 0.05) / 0.39),
    land = ease((u - 0.68) / 0.17),
    trail = sin(pi * u);
  const random = rng(1737),
    deck = along(to, up, 0.033);
  // The warning opens on the destination before the host leaves its feet.
  g.glow(...deck, 27 * unit, '#ff381c', steady ? 0.39 : 0.62 + land * 0.37);
  for (let i = 0; i < 17; i++) {
    const a = (2 * pi * i) / 17 + 0.27,
      w = unit * (20 - 8 * u + random() * 2.33);
    const p = along(deck, right(a), w),
      h = (1 + 10 * random()) * unit * rise * (1 - land);
    g.rod(p, along(deck, right(a + 0.24), w), 0.012, i % 5 ? '#ff9757' : '#ffdec2', 3);
    if (h > 0.02) facet(g, p, [cos(a) * 0.4, 1, sin(a) * 0.4], h, i % 4 === 0);
  }
  if (steady) return;
  if (u < 0.73) fracture(g, from, u / 0.73, [-dir[0], 0, -dir[2]]);
  if (u > 0.66) fracture(g, to, (u - 0.66) / 0.36, dir);
  g.glow(...along(body, up, 30 * unit), 0.95, '#ff2c32', 0.43 * trail);
  // Use the room's travelled distance. An obstructed shift must not leave
  // a trail beyond the last safe position even if its clock kept advancing.
  const p = clamp(hypot(...delta(body, from)) / distance);
  for (let i = 0; i < 84 && u < 0.96; i++) {
    const cursor = random(),
      j = p + 0.055 * random() - 0.64 * cursor;
    const h = (7 + 52 * random()) * unit,
      dx = (0.5 - random()) * 13 * unit;
    const length = (0.91 + random() * 4.1) * unit * min(1, trail * 1.6);
    if (j <= 0 || j > 1 || length < 0.004) continue;
    const at = along(along(lerpPoint(from, to, j), up, h), right(g.cam.yaw), dx);
    if (i % 3) streak(g, at, along(at, dir, -length * 2.21), i % 5 ? '#ec3542' : '#ff9e75');
    else facet(g, at, [-dir[0], (random() - 0.5) * 1.21, -dir[2]], length, i % 6 === 0);
  }
  if (u > 0.69 && u < 0.98) {
    const k = sin((pi * (u - 0.69)) / 0.29);
    g.glow(...along(to, up, 21 * unit), 1.2, '#ff9453', k * 0.82);
    g.glow(...deck, 36 * unit, '#ff9056', k);
  }
}

// Charge motes first converge on each wrist, then on the unified bore.
function gather(g: G, at: Point, u: number, t: number, wrist: boolean, steady: boolean) {
  const k = wrist ? ease(u / 0.31) * (1 - ease((u - 0.48) / 0.12)) : u;
  if (k <= 0) return;
  g.glow(...at, unit * (wrist ? 16 : 25 * k), wrist ? '#ff482a' : '#ff3b19', k * (steady ? 0.4 : wrist ? 0.57 : 0.89));
  if (steady) return;
  const random = rng(wrist ? 189 : 912),
    count = wrist ? 5 : Math.round(4 + 20 * k);
  for (let i = 0; i < count; i++) {
    const v = 1 - (wrist ? (u * 2 + random()) % 1 : (random() + t * (1.4 + random())) % 1);
    const a = wrist ? i * 1.256 + u * 3.6 : random() * pi * 2 + v * 0.67;
    const p = along(at, radial(a, right(g.cam.yaw)), v * (wrist ? 12 : 8 + 22 * random()) * unit);
    streak(
      g,
      p,
      lerpPoint(p, at, 0.17),
      wrist ? '#ffbe77' : v < 0.49 ? '#ffdf95' : '#ff5849',
      k > 0.85 && i % 7 === 0 ? 0.018 : 0.01,
    );
  }
}

function impact(g: G, at: Point, source: Point, t: number, steady: boolean) {
  const back = delta(source, at),
    distance = hypot(...back);
  // An unobstructed 17 m ray ended in air. A hit ends at the clipped
  // world point, with the sparks rebounding on the shooter's side.
  if (distance >= 16.999 || distance < 0.01) return;
  const p = lerpPoint(at, source, min(1, 0.038 / distance));
  if (hypot(...delta(p, eye(g))) < 0.48) return;
  g.glow(...p, 26 * unit, '#ff4416', steady ? 0.38 : 0.94);
  g.glow(...p, 0.24, '#fffed6', steady ? 0.53 : 1.35);
  if (steady || hypot(...delta(p, eye(g))) < 0.7) return;
  // Only a clipped endpoint has a reflecting surface. Keep this candidate on the shooter's side.
  g.light(...p, '#ff743a', 0.53, 2.35, 'lattice');
  const random = rng(7492),
    ax = right(g.cam.yaw);
  for (let i = 0; i < 30; i++) {
    const k = (random() + t * (1.2 + 2.25 * random())) % 1,
      z = random(),
      a = (random() - 0.5) * 3.4;
    const bounce = (6 + z * 29) * unit,
      lift = (4 + random() * 24) * unit,
      n = (0.07 + 0.09 * z) * (1 - k);
    const path = (s: number): Point => {
      const q = lerpPoint(p, source, min(1, (bounce * s) / distance));
      return along(along(q, up, lift * s - 29 * unit * s * s), ax, sin(a) * bounce * s * 0.61);
    };
    const hot = k < 0.28;
    streak(
      g,
      path(k),
      path(max(0, k - n)),
      hot ? '#fff0b8' : k < 0.71 ? '#ff914a' : '#dd3828',
      z > 0.75 ? 0.018 : 0.01,
    );
    if (i % 4 === 0) facet(g, path(k), radial(a + k * 5, ax), unit * (3 - 2 * k), hot);
  }
}

// The first span bridges the animated socket to the simulation's fixed line.
// From there aim, flight, impact and cover all use the same world points.
const seeking: AimInk = { width: 0.019, least: 0, seeking: '#ff7f5f', edge: '#ff7151', core: '#ffe0a6' };

function beam(g: G, f: Flicker, start: Point, muzzle: Point, end: Point, u: number, steady: boolean) {
  const ray = delta(end, muzzle),
    distance = hypot(...ray);
  if (distance < 0.01) return;
  // A near wall can clip the ray before the projected socket. Only show
  // the surface reaction there, never a backwards beam from behind cover.
  if (dot(delta(end, start), ray) <= 0) {
    if (f.state === 'fire') impact(g, end, muzzle, f.tick / 60, steady);
    return;
  }
  // The specimen shot has no damage volume, so keep its whole span
  // straight between the two visible points, the moving bore and glass.
  const join = f.demo ? end : lerpPoint(muzzle, end, min(1, 1.65 / distance));
  const t = f.tick / 60,
    fire = f.state === 'fire';
  const k = fire ? 1 : u;
  const power = (1 - ease((u - 0.79) / 0.24) * 0.52) * (steady ? 1 : 1 + 0.08 * sin(Math.floor(t * 20) * 2.13));
  const random = rng(79 + Math.floor(t * 30));
  const camera = eye(g);
  function span(a: Point, b: Point, travel: number) {
    const shown = ahead(g, a, b);
    if (!shown) return;
    travel += shown[2];
    [a, b] = shown;
    const length = hypot(...delta(b, a));
    if (length < 0.001) return;
    if (!fire) {
      aimLine(g, a, b, seeking, f.locked, travel, steady ? 0 : t * 0.84);
      return;
    }
    const n = normal(g, a, b);
    const w = unit * power * 0.87;
    ribbon(g, a, b, n, -w, w, '#fffbcf');
    for (const side of [-1, 1]) {
      ribbon(g, a, b, n, side * w, side * w * 2, '#ffab55');
      ribbon(g, a, b, n, side * w * 2, side * w * 2.58, '#ff2a24');
      if (steady) continue;
      let previous = a;
      for (let j = 0.09; j < length; j += 0.08 + random() * 0.24) {
        const v = j / length;
        const disc = side * (w * 2 + unit * (1 + random() * 2.25 + sin(j * 2.86 - t * 32))) * sin(pi * v) ** 0.43;
        const p = along(lerpPoint(a, b, v), n, disc);
        streak(g, previous, p, random() > 0.4 ? '#ff744c' : '#ffda85', 0.007);
        previous = p;
      }
      streak(g, previous, b, '#ff744c', 0.007);
    }
    // Subdued light between the filaments. Never bloom over the lens.
    for (let i = 0.12; i < length; i += 0.24) {
      const p = lerpPoint(a, b, i / length);
      if (hypot(...delta(camera, p)) > 0.9) g.glow(...p, 0.44, '#ff2912', steady ? 0.16 : 0.48 * power);
    }
  }

  const reach = hypot(...delta(start, join));
  if (k > 0.14) {
    span(start, join, 0);
    span(join, end, reach);
  }
  if (clearance(g, start) < 0) {
    if (fire) impact(g, end, muzzle, t, steady);
    return;
  }
  if (!fire) {
    if (k < 0.53) return;
    gather(g, start, u, t, false, steady);
    g.glow(...start, 0.2 * k, '#fff6cf', 0.9 * k);
    if (f.locked) {
      const n = normal(g, start, end),
        size = (1 - clamp((k - 0.75) * 4)) * 9 * unit + 0.075;
      for (const side of [-1, 1]) {
        const p = along(start, n, size * side);
        streak(g, p, along(p, n, -side * size * 0.42), '#ffe6ae', 0.018);
        streak(g, p, along(p, delta(end, start), min(0.19 / distance, 1)), '#ff9354', 0.016);
      }
      g.glow(...start, 0.41, '#ff9453', steady ? 0.35 : 0.94);
    }
    if (!steady && (f.demo || f.locked)) g.light(...start, '#ff4316', 0.31 * k * k, 2.6, 'lattice');
    return;
  }
  const star = power * unit * (3.35 + (steady ? 0 : 3.92 * (1 - ease(u / 0.27))));
  const axis = right(g.cam.yaw);
  g.glow(...start, 40 * unit, '#ff3716', steady ? 0.38 : 0.97);
  g.glow(...start, star * 3, '#fff7ce', steady ? 0.82 : 1.35);
  if (!steady) {
    for (let i = 0; i < 15; i++) {
      const angle = (pi * 2 * i) / 15,
        z = star * (0.9 + 1.74 * random());
      streak(g, start, along(start, radial(angle, axis), z), i % 2 ? '#ffcd73' : '#fff0bf', i % 3 ? 0.009 : 0.017);
    }
    if (f.demo) g.light(...lerpPoint(start, end, 0.72), '#ff7038', 0.82 * power, 3.24, 'lattice');
    else g.light(...start, '#ff541f', 0.43 * power, 2.95, 'lattice');
  }
  impact(g, end, muzzle, t, steady);
}

function bleedHeat(g: G, at: Point, u: number) {
  const random = rng(515),
    axis = right(g.cam.yaw);
  for (let i = 0; i < 15; i++) {
    const speed = 0.85 + random(),
      time = (u * speed + 0.8 * random()) % 1;
    const side = ((random() - 0.5) * 8 + sin(i + time * 6) * time * 5) * unit;
    const p = along(along(at, axis, side), up, (3 + 16 * random()) * time * unit);
    g.glow(...p, unit * (2 + time * 3), i % 3 ? '#caa69c' : '#ffa35e', (1 - u) * (1 - time) * (i % 3 ? 0.37 : 1.3));
  }
}

// The room advances actions at 60 Hz. The artwork samples the corresponding
// normalised phases independently of display rate.
function pose(e: Host, f: Flicker): [string, number] {
  if (e.hp <= 0 || f.state === 'death') return [f.burst ? 'burst' : 'death', clamp(e.age / 2.4)];
  if (e.hurt > 0 && (f.state === 'idle' || f.state === 'walk' || f.state === 'listen'))
    return ['hurt', clamp(1 - e.hurt / 0.16)];
  // The room keeps ticking while the pilot is uphill. Reserve the crown
  // turn for the 39-tick countdown when they round the bend or fire early.
  if (f.state === 'idle' || (f.state === 'listen' && f.ready === 39)) return ['idle', (f.tick / 108) % 1];
  if (f.state === 'listen') return ['listen', clamp(f.ready === undefined ? f.tick / 39 : 1 - f.ready / 39)];
  if (f.state === 'walk') {
    const stride = ((f.tick * 1.8) / (60 * 1.06)) % 1;
    return ['walk', f.backing ? (1 - stride) % 1 : stride];
  }
  const ticks = { charge: 69, fire: 41, shift: 29, stun: 65, recover: 48 };
  return [f.state, clamp(f.tick / ticks[f.state])];
}

/** Pose this spawn on its actual deck. A preview can omit the live run's wound painter. */
export function drawFlicker(
  g: G,
  e: Host,
  steady: boolean,
  stagger?: Stagger,
  readFrame: typeof flickerFrame = flickerFrame,
): Point | undefined {
  const f = e.flicker;
  if (!f || e.t < 0) return;
  const size = stature(e),
    tall = enemySize.husk * size;
  unit = native * size;
  const attack = e.hp > 0 && e.assault;
  const [clip, u, yaw = f.yaw] = attack ? flickerPose(attack) : pose(e, f);
  const dir = facing(sin(yaw), cos(yaw), sideFrom(g.cam, e.x, e.z));
  const cel = readFrame(e.id, clip, u, dir, g);
  // A promoted Husk uses the same emergence as the rest of its band, sockets included.
  const lift = e.lift ?? 0;
  const rising = e.contact ? 0 : (1 - ease(e.appearance ?? 1)) * 0.85;
  const base = lift - (field ? groundDig(e.x, e.z, lift) : 0) - (rising + (e.sunk ?? 0) * 0.45) * tall;
  const { x, y, z, picture } = stagger?.(e, base, cel.picture) ?? { x: e.x, y: base, z: e.z, picture: cel.picture };
  const body: Point = [x, y, z],
    axis = right(g.cam.yaw);
  const socket = ([a, b]: Socket): Point => along(along(body, axis, (a + 0.5 - 80) * unit), up, (88 - b - 0.5) * unit);
  const dead = clip === 'death' || clip === 'burst';
  // Reuse the Husk's contact patch. Its expansion starts at this clip's
  // actual deck contact, independent of the ordinary Husk death variant.
  const age = dead ? e.age - flickerGround(e) + Hostiles.groundAt('husk', e.id) : 0;
  Hostiles.shadow(g, 'husk', x, y, z, tall, dead, dead ? 'death' : null, age, e.id, sloping(x, z, y));
  g.cast(cel.picture, x, y - 24 * unit, z, 160 * unit, 112 * unit);
  const heat = clip === 'fire' ? 1 : clip === 'charge' ? ease((u - 0.11) / 0.87) : 0;
  const pulse = clip === 'listen' ? sin(pi * clamp((u - 0.17) / 0.65)) : 0;
  // Transmit the same countdown through the red seams of the actual exposure. The mask
  // comes from its painted pixels, so the pulse follows every wound and change of direction.
  const glow = dead || steady ? 0 : 0.12 * pulse + heat * (0.51 + 0.12 * sin(f.tick * 0.32));
  g.sprite(picture, x, y - 24 * unit, z, 160 * unit, 112 * unit, under(e, x, z, y), false, undefined, glow);

  // The beam on a special follows the room's attack endpoints, never the
  // dormant focus ray left by an earlier shot. Use the current hand sockets.
  if (attack) {
    const tint =
      attack.move === 'eruption'
        ? '#ffc966'
        : attack.move === 'discharge'
          ? '#ef52ac'
          : attack.move === 'sweep'
            ? '#fa733b'
            : attack.move === 'pulse'
              ? '#ffb36c'
              : '#f53838';
    for (const hand of cel.hands) {
      const joint = socket(hand);
      g.glow(...joint, unit * (7 + 12 * heat), tint, (steady ? 0.32 : 0.6) * (0.4 + heat));
      if (!steady && clip === 'charge') gather(g, joint, u, attack.age, true, steady);
    }
    if (clip === 'shift') {
      g.glow(...socket(cel.head), 0.44, '#ff5142', 0.35);
    } else if (heat > 0) {
      g.glow(...socket(cel.bore), unit * (10 + 8 * heat), tint, (steady ? 0.42 : 1) * heat);
    }
    return socket(cel.bore);
  }
  if (clip === 'shift') {
    shift(g, f, [e.x, base, e.z], u, steady);
    return;
  }
  const head = socket(cel.head);
  if (dead) {
    if (!steady && e.age < 0.5) {
      g.glow(...head, 35 * unit, '#ff4e24', (1 - e.age * 2) * 0.61);
      if (f.burst) fracture(g, head, e.age * 2, axis);
    }
    return;
  }
  const active = clip === 'charge' || clip === 'fire';
  g.glow(...along(head, up, 7 * unit), 23 * unit, '#f8181a', 0.14 + heat * 0.24);
  if (cos((dir * pi) / 4) >= -0.2) g.glow(...head, 9 * unit, '#ff3620', 0.22 + 0.44 * pulse + 0.35 * heat);
  const bore = socket(cel.bore);
  if (active && f.ray) {
    if (clip === 'charge' && u < 0.6)
      for (const hand of cel.hands) gather(g, socket(hand), u, f.tick / 60, true, steady);
    const muzzle: Point = [e.x, base + 0.93 * size, e.z];
    const start = clip === 'fire' ? bore : lerpPoint(muzzle, bore, ease(u / 0.59));
    beam(g, f, start, muzzle, f.ray, u, steady);
  } else if (clip === 'stun' || clip === 'recover') {
    if (!steady) {
      if (clip === 'stun' && u < 1 / 1.75) fracture(g, head, u * 1.75, [-sin(f.yaw), 0, -cos(f.yaw)]);
      if (clip === 'stun' && u < 0.32) g.glow(...head, 26 * unit, '#ff5134', 1 - u / 0.32);
      for (const hand of cel.hands) bleedHeat(g, socket(hand), u);
    }
    g.glow(...bore, 18 * unit, '#ff4b12', 0.56 * (1 - u) ** 1.4);
  }
  return undefined;
}
