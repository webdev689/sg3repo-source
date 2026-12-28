// The vault's living crystal. Both gauntlets are socketed to the same cel used by the
// organ hit tests. Their blades grow in 3D and their trailing edges close on the contact tick.
import type { Point } from '../render/g.ts';
import type { Host, Shock, Volley } from '../run.ts';
import { Hostiles } from './elsewhere.ts';
import { localNode } from '../hostiles/guardianNodes.ts';
import { attackFloor, bulwarkBase } from './level.ts';
import { g, prefs } from './frame.ts';
import { guardianClock } from './bulwark.ts';
import { bulwarkTime, clamp, cos, ease, enemySize, hypot, max, min, mix, pi, sin } from './shared.ts';

const hot = ['#ff7643', '#ff6637', '#fd586d', '#ffc23f', '#ff442a', '#fb4678'];
const edge = ['#ffd58a', '#ffe1b0', '#ffbe95', '#fff0ac', '#ffa763', '#ffd5c5'];
export const lockColour = (phase: number, level: number) => (level > 0.7 ? edge : hot)[phase]!;

// Palm heights measured in the authored 208×172 cels. contactsAt supplies horizontal
// registration but its other axis is the footprint on the floor, even with a hand raised.
const raise = [148, 148, 148, 148, 145, 136, 122, 109, 93, 78, 63, 51, 44, 42, 42, 42];
const fall = [42, 43, 47, 54, 71, 91, 112, 131, 145, 152];

type Local = (side: number, up: number, out: number) => Point;

// The hot edge hooks back into the dark side. Its leading spur is swept down from the
// shoulder. A low wave spreads wide, a charge points forwards and the crossing blades fold in.
function blade(local: Local, size: number, angle: number, phase: number, lead: number) {
  const forward = sin(angle),
    up = cos(angle);
  const tip = (length: number, width: number, depth: number) =>
    local(size * (length * forward + width * up), size * (length * up - width * forward), size * depth);
  const root = tip(0, 0, 0),
    notch = tip(0.52, -0.12, lead * 0.35),
    spine = tip(0.62, 0.14, lead * 0.52),
    ridge = tip(0.62, 0.05, lead * 0.57 + 0.16),
    barb = tip(1, -0.06, lead),
    rear = tip(0.53, 0.27, lead * 0.4);
  g.tri(root, notch, ridge, '#822035');
  g.tri(root, ridge, spine, '#c83733');
  g.tri(root, spine, rear, '#5a1929');
  g.tri(notch, barb, ridge, hot[phase]!);
  g.tri(spine, ridge, barb, '#9b2538');
  g.rod(ridge, barb, 0.017 * size, edge[phase]!, 3);
  g.glow(...ridge, size * 0.55, hot[phase]!, 0.55);
}

export function castTalons(foe: Host, volley: Volley, t: number) {
  const [action, age] = guardianClock(foe, t),
    swing = action === 'attack',
    phase = volley.phase,
    scale = enemySize.bulwark / 172,
    rise = ease((t - volley.start) / 0.76),
    drop = swing ? ease(age / bulwarkTime.contact) : 0;
  if (rise < 0.01) return;
  const row = swing
    ? fall[min(9, Math.floor((age * 25) / bulwarkTime.recover + 1e-9))]!
    : raise[min(15, Math.floor(age * 20 + 1e-9))]!;
  const base = bulwarkBase(foe),
    contacts = Hostiles.contactsAt(action, age, foe.mask);
  const right = cos(g.cam.yaw),
    across = sin(g.cam.yaw);
  for (const side of [-1, 1]) {
    if (foe.mask === (side < 0 ? 1 : 2)) continue;
    const palm = contacts[side < 0 ? 5 : 8]!;
    const x = (palm[0] + 0.5 - 104) * scale,
      y = (164 - row) * scale;
    const local: Local = (dx, dy, dz) => [
      foe.x + (x + dx * side) * right - (dz + 0.05) * across,
      base + max(0.087, y + dy),
      foe.z + (x + dx * side) * across + (dz + 0.05) * right,
    ];
    const tilt = phase === 5 ? 1.13 + 2.98 * drop : phase === 3 ? 1.5 + 0.15 * drop : 0.34 + 2.5 * drop;
    const size = rise * (phase === 5 ? 1.55 : phase === 3 ? 1.32 : 0.88);
    // Three barbs unfurl in succession on a rupture. The central spear on the charge
    // tilts towards the camera while two shorter teeth trail the leading edge.
    const teeth = phase === 2 || phase === 4 ? 3 : phase === 1 ? 2 : 1;
    for (let j = 0; j < teeth; j++) {
      const delay = 0.13 * j,
        spread = j === 0 ? 0 : j === 1 ? 0.56 : -0.56,
        length = (j ? 0.73 : 1) * size * ease((rise - delay) * 2);
      if (length > 0.02) blade(local, length, tilt + spread, phase, phase === 4 ? 1.4 : 0.22);
    }
    g.glow(...local(0, 0, 0), 0.88 * rise, hot[phase]!, 0.6 * rise);
    if (prefs.steady) continue;
    // Fragments spiral into the palm, then shear off and spin away as the hand descends.
    for (let j = 0; j < 9; j++) {
      const u = (t * 1.42 + 0.618 * j) % 1,
        radius = (0.18 + 0.65 * (1 - u)) * rise,
        a = j * 5.65 + side * 4.7 * t,
        dx = radius * cos(a),
        dy = radius * sin(a) + drop * 0.89,
        reach = 0.16 + u * 0.19;
      const here = local(dx, dy, reach);
      g.rod(here, local(dx * 1.14, dy * 1.14 + drop * 0.23, reach - 0.07), 0.017 * rise, edge[phase]!, 3);
    }
    // Opposing streaks trail the two blades under the core. Their intersection stays
    // below the socket, even if one of the forearms fills the camera at close reach.
    if (phase === 5 && swing && drop > 0.2) {
      const progress = clamp((drop - 0.2) / 0.78);
      const path = (u: number) => local(2.1 - u * 3.55 - side * x, 0.18 + (1 - u) ** 2 * 2.92 - y, 0.23 + 0.5 * u);
      for (let k = 0; k < 7; k++) {
        const head = progress - k * 0.074;
        if (head > 0)
          g.rod(path(head), path(max(0, head - 0.074)), 0.031 - 0.004 * k, k < 2 ? edge[phase]! : hot[phase]!, 3);
      }
      g.glow(...path(progress), 0.42, hot[phase]!, 0.61);
    }
    if (phase === 4 && swing) {
      // Dust and heat fan backwards along the actual rush, even if the player turned away.
      const origin = volley.tracks[0]![0];
      for (let j = 0; j < 6; j++) {
        const u = j / 6,
          a = local(0.33 * u, 0, 0);
        const trail = (f: number): Point => {
          const x = a[0] + (origin.x - foe.x) * f,
            z = a[2] + (origin.z - foe.z) * f;
          return [x, attackFloor(x, z) + 0.13 + f * f * 1.25 + 0.15 * sin(j + 13 * t), z];
        };
        g.rod(trail(u), trail(u + 0.14), 0.05 * (1 - u), j % 2 ? '#ba5330' : '#ffa144', 3);
      }
    }
  }
}

// The shock's front sweeps out to the actual capsule boundary. Keep a low wave below
// 25 cm, the clearance for a jump. The charge and crosscut leave hot, splintered grooves.
export function impactFront(shock: Shock, dt: number) {
  if (shock.phase < 3 || dt < 0 || dt >= 0.54) return;
  const phase = shock.phase,
    p = dt / 0.54,
    spread = (0.08 + 0.92 * ease(p * 1.4)) * shock.radius;
  for (const [a, b] of shock.tracks) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      length = hypot(dx, dz);
    if (length < 0.1) continue;
    for (const side of [-1, 1]) {
      const strand = (f: number, advance: number, h: number): Point => {
        const x = mix(a.x, b.x, f) + (side * dz * advance) / length,
          z = mix(a.z, b.z, f) - (side * dx * advance) / length;
        return [x, attackFloor(x, z) + h, z];
      };
      const crest = 0.08 + (phase === 3 ? 0.14 : 0.36) * (1 - p);
      const end = Math.ceil(length * 1.5);
      for (let j = 0; j < end; j++) {
        const f = j / end,
          mid = (j + 0.47) / end,
          tip = strand(mid, spread, crest * (0.83 + 0.17 * sin(j * pi * 0.57))),
          l = strand(f, spread, 0.07),
          r = strand((j + 1) / end, spread, 0.07);
        g.tri(l, tip, r, p < 0.5 ? hot[phase]! : '#9e2b33');
        g.rod(l, tip, 0.022 * clamp(1 - p), edge[phase]!, 3);
      }
    }
  }
}

// Cracked shell plates lock around the next vulnerable socket for a moment, then
// peel away. Leave an aperture at its centre so players can still aim through it.
export function shellGuard(foe: Host, t: number, fraction: number) {
  const [action, age] = guardianClock(foe, t),
    part = foe.mask === 1 ? 1 : foe.mask === 2 ? 0 : 2,
    site = Hostiles.pointsAt(action, age, foe.mask)[part]!;
  const h = enemySize.bulwark,
    [u, v] = site,
    origin = foe.bearing === undefined ? null : localNode(site, part),
    yaw = foe.bearing === undefined ? g.cam.yaw : -foe.bearing,
    x = origin ? (origin[0] * h) / 172 : (u - 0.5) * h * Hostiles.aspect.bulwark,
    y = bulwarkBase(foe) + (origin ? (origin[1] * h) / 172 : (v - Hostiles.foot.bulwark) * h),
    right = cos(yaw),
    across = sin(yaw),
    forward = origin ? (origin[2] * h) / 172 : 0,
    unlock = ease((fraction - 0.69) / 0.31),
    size = 1.07 - ease(fraction * 7) * 0.21 + unlock * 0.52;
  for (let j = 0; j < 8; j++) {
    const base = ((j + fraction * (prefs.steady ? 0 : 1.53)) * pi) / 4;
    const vertex = (a: number, r: number, f: number): Point => {
      const side = x + size * r * cos(base + a);
      f += forward;
      return [foe.x + side * right - f * across, y + size * r * sin(base + a), foe.z + side * across + f * right];
    };
    const l = vertex(-0.36, 0.42, 0.07),
      r = vertex(0.36, 0.42, 0.07),
      apex = vertex(0, 0.62 - unlock * 0.2, 0.19),
      edge = vertex(0, 0.34 + unlock * 0.08, 0.14);
    g.tri(l, apex, edge, '#8b431d');
    g.tri(r, apex, edge, '#db7d2f');
    g.rod(l, edge, 0.02 * (1 - unlock), '#ffe378', 3);
    g.glow(...edge, 0.28, '#ffbd52', 0.49 * (1 - unlock));
  }
}
