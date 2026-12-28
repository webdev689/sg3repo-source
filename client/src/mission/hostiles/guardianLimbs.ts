// Project the Bulwark's digging arms and four walking legs in rig space. Each
// plate rides a bone from the same pose as the claws that contact the ground.
import type { BossForm } from '../../rules/enemies.ts';
import { basalt, bone, frost, gold, horn, iron, marrow, red, royal, scar } from './bossInk.ts';
import { foot, hand } from './guardianDigits.ts';
import type { Anatomy } from './guardianPose.ts';
import { type Ramp, type Sculpt, type V, add, cross, lerp, mul, shade, sub, unit } from './guardianSculpt.ts';

type Arm = Anatomy['arms'][number];
type Leg = Anatomy['legs'][number];

const { sin, cos, max } = Math;
const metal = { bulwark: basalt, ravager: iron, tyrant: iron, amalgamation: marrow };
const trim = { bulwark: red, ravager: frost, tyrant: royal, amalgamation: scar };
const tip = { bulwark: iron, ravager: horn, tyrant: gold, amalgamation: bone };
const tendon = { bulwark: scar, ravager: frost, tyrant: royal, amalgamation: scar };

// The outward axis is the projection of local X onto the plane of the joint.
// The other axis rolls continuously from the front to the underside of a raised arm.
function boneFrame(a: V, b: V, side: number, reference: V = [1, 0, 0]) {
  const along = unit(sub(b, a));
  const forward = unit(cross(along, reference));
  const out = mul(cross(forward, along), side);
  return (t: number, x: number, z: number): V => {
    const p = lerp(a, b, t);
    return [p[0] + x * out[0] + z * forward[0], p[1] + x * out[1] + z * forward[1], p[2] + x * out[2] + z * forward[2]];
  };
}
type At = ReturnType<typeof boneFrame>;

// A fluted, double-beveled shingle. The lip overlaps the buried edge of the
// next one, leaving a deep notch around each rotating joint.
function scale(g: Sculpt, at: At, t: number, length: number, w: number, z: number, pal: Ramp, gain: number) {
  const point = (u: number, x: number, r: number) => at(t + u * length, x * w, z + Math.sign(z) * r * w);
  const rim = [
    point(0.04, -0.28, -0.43),
    point(0.2, -0.91, -0.36),
    point(0.75, -0.8, -0.21),
    point(1, 0.14, 0.15),
    point(0.69, 0.96, -0.24),
    point(0.08, 0.78, -0.49),
  ];
  const crest = point(0.32, 0.03, 0.54),
    keel = point(0.71, 0.12, 0.36);
  const seat = point(0.41, 0, -0.72);
  for (let i = 0; i < 6; i++) {
    const a = rim[i]!,
      b = rim[(i + 1) % 6]!;
    const light = [4.65, 3.58, 2.43, 3.32, 4.6, 5.52][i]! + gain;
    g.tri(a, b, i === 2 || i === 3 ? keel : crest, shade(pal, light));
    g.tri(a, b, seat, shade(pal, light - 1.57));
  }
  g.tri(crest, keel, rim[2]!, shade(pal, 3.9 + gain));
  g.tri(crest, keel, rim[4]!, shade(pal, 4.84 + gain));
  g.line(crest, keel, 0.62, shade(pal, 6.45 + gain));
}

function leg(g: Sculpt, m: Anatomy, l: Leg, form: BossForm) {
  const { s, i, socket, knee, ankle, legFall } = l;
  const pal = metal[form],
    glint = trim[form];
  const weak = m.damage(s),
    dim = (i ? -0.7 : 0.18) - 0.66 * legFall;
  const sinew = weak ? scar : tendon[form];
  const rot = form === 'amalgamation',
    fast = form === 'ravager',
    heavy = form === 'bulwark';
  const thick = rot ? 1.23 : fast ? 0.84 : 1;
  const thigh = boneFrame(socket, knee, s),
    shin = boneFrame(knee, ankle, s);
  const bump = (x: number, y: number, z: number): V => add(knee, [s * x, y, z]);
  g.rod(socket, knee, 10.25 * thick, 8.42 * thick, rot ? marrow : sinew, dim - 0.46, 5);
  scale(g, thigh, 0.08, 0.86, 10.6 * thick, -8.74 * thick, pal, dim - 0.37);
  g.rod(knee, ankle, 8.28 * thick, 5.71, rot ? scar : iron, dim, 5);
  g.gem(knee, 9.74 * thick, 9.6, 9.11, pal, 0.18 + dim, 5);
  g.gem(ankle, 6.11, 6.12, 6.38, rot ? marrow : horn, 0.32 + dim, 4);
  // The pair of flexors is visible at the back of the knee through the full stride.
  for (const side of [-1, 1]) {
    g.rod(shin(0.03, side * 4, -4), shin(0.61, side * 4.5, -5), 3.3, 2.27, rot ? bone : basalt, dim, 4);
    g.rod(shin(0.61, side * 4.5, -5), shin(0.97, side * 2, -3), 2.34, 1.56, rot ? marrow : sinew, dim + 0.42, 4);
  }
  scale(g, shin, -0.08, 0.8, heavy ? 10.6 : 7.94, 7.84, pal, dim);
  g.shard(bump(2, 2, 5), bump(10 + 2 * i, 13.9 - 4 * i, 9), 4.4, glint, dim + 0.4, 4);
  g.shard(thigh(0.42, 0, -3), bump(8, 10, -11), 5.15, tip[form], dim, 4);
  if (rot) {
    const burden = s === 1 && i === 1;
    for (let j = 0; j < (burden ? 5 : 3); j++) {
      const t = 0.14 + 0.184 * j;
      g.shard(shin(t, 4, 0), shin(t - 0.24, 13 + (burden ? 5 : 0), 2.3 * sin(j)), 3.8 - j * 0.25, bone, dim, 4);
    }
    g.line(bump(-3, 5, 5), shin(0.57, -5, 7), 1.8, shade(marrow, 5));
  } else if (fast) {
    // The leading talon folds back clear of the knee on the downstroke.
    g.shard(shin(0.84, 2.7, 4), bump(15, 6 + 9 * l.flight, 1), 6.22, horn, 0.21 + dim);
    g.shard(shin(0.97, 4, 4), shin(0.18, 6, 5), 3.6, frost, 0.68 + dim, 4);
  } else {
    g.shard(shin(0.9, 1, 4), shin(0.24, 8, 6), 4.38, tip[form], dim + 0.55, 4);
    g.shard(shin(0.91, 0, 4), shin(0.47, 0, 11), 3.32, glint, dim + 0.39 + weak * 0.44, 4);
  }
  foot(g, m, l, pal, tip[form]);
}

function guard(g: Sculpt, m: Anatomy, a: Arm, at: At) {
  const damage = m.damage(a.s),
    flare = a.opening + 0.48 * m.rage;
  for (let i = 2; i >= 0; i--) {
    const t = 0.295 * i;
    if (i === 1 && damage) {
      // Splintered middle binding exposes the swollen tendon and snapped end.
      g.rod(at(t, -6, 10), at(t + 0.37, -4, 10), 4.4, 2.8, scar, 0.67);
      g.shard(at(t, 4, 8), at(t + 0.12, 10, 17), 4.66, basalt, 0.38);
      g.shard(at(t + 0.12, 6, 9), at(t + 0.28, 13, 12), 2.14, bone, 0.65, 4);
      continue;
    }
    scale(g, at, t, 0.46, 15.2 - i * 1.65, 12.3 - 1.1 * i, i === 1 ? basalt : iron, 0.54 - i * 0.1);
    const high = at(t, 18 - i, 5);
    g.shard(at(t + 0.24, 6, 4), high, 9.56 - i * 0.8, basalt, 0.7, 5);
    g.shard(at(t + 0.21, 11, 4), at(t - 0.15, 23 - i, 6), 4.2, red, 0.1 + flare, 4);
    g.line(at(t + 0.09, 11, 6), high, 1, shade(iron, 6));
    g.shard(at(t + 0.16, 5, -6), at(t - 0.18, 13, -12), 5.1, iron, 0.48, 4);
  }
}

// Beveled shoulder sickle and opposing wrist shear. A broken side retracts
// into the mount. The point turns forward as the claws strike the floor.
function sickle(g: Sculpt, m: Anatomy, a: Arm, at: At) {
  const { s, root, opening, drive, give } = a;
  const torn = m.damage(s);
  const curl = m.phase === 5 ? 1.5 : 1;
  const span = (1 - 0.38 * torn) * (1 - 0.56 * give);
  const cut = 0.06 + 0.14 * m.rage - 0.2 * opening + 0.48 * drive * curl + 0.66 * give;
  const base = lerp(root, a.elbow, 0.46);
  const arc = (x: number, y: number, z: number): V =>
    add(base, [s * (x * span + 4), span * (y * cos(cut) - z * sin(cut)), span * (z * cos(cut) + y * sin(cut))]);
  const rim = [
    arc(-6, 5, 0),
    arc(20, 13, -5),
    arc(34, 31, -6),
    arc(32, 49, -3),
    arc(19, 64, 2),
    arc(3, 68, 6),
    arc(-12, 60, 10),
    arc(-19, 44, 15),
  ];
  const widths = [9, 13, 11, 10, 8, 5.3, 3, 0];
  const segment = rim.map((p, i) => {
    const d = unit(sub(rim[Math.min(rim.length - 1, i + 1)]!, rim[max(0, i - 1)]!));
    const normal: V = [d[1] * s, -d[0] * s, 0];
    const w = widths[i]! * span;
    return [add(p, mul(normal, w)), add(p, [0, 0, w * 0.72]), sub(p, mul(normal, w)), sub(p, [0, 0, w * 0.62])];
  });
  for (let i = 1; i < rim.length; i++) {
    const prev = segment[i - 1]!,
      next = segment[i]!;
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      const pal = j === 1 || j === 2 ? frost : iron;
      const light = (j === 1 ? 4.2 : j === 2 ? 3.3 : 3.6) + 0.24 * i + 0.6 * opening;
      g.tri(prev[j]!, prev[k]!, next[j]!, shade(pal, light - 0.77));
      if (i !== rim.length - 1) g.tri(next[j]!, prev[k]!, next[k]!, shade(pal, light + 0.38));
    }
    g.line(prev[2]!, next[2]!, i === 7 ? 0.44 : 0.87, shade(bone, 5.72 + 0.23 * i));
    if (i > 1 && i < 5) {
      const tooth = lerp(next[2]!, base, 0.26);
      g.shard(lerp(next[2]!, next[1]!, 0.38), tooth, 2.56 * span, frost, 0.41 + opening, 4);
    }
  }
  const height = 1 - 0.48 * torn;
  const point = at(0.73 - 0.78 * height, 11 + 13 * height, 4.6);
  g.shard(at(0.96, 6, 0), point, 9.66, iron, 0.43, 5);
  g.shard(at(0.92, 9, 4.1), point, 5.55, frost, 0.62 + opening, 5);
  g.line(at(0.82, 13, 4.2), point, 0.92, shade(bone, 7));
  const thumb = at(0.6, -6, 3),
    hook = at(0.78, -18 + opening * 8, 7);
  g.rod(thumb, hook, 7, 5, horn, 0.54, 5);
  g.gem(hook, 5.7, 5.71, 5.7, iron, 0.44, 4);
  g.shard(hook, at(1.19, -12, 11), 5.2, iron, 0.65, 5);
  g.shard(thumb, at(0.83, -22 + opening * 8, 9), 4.88, frost, opening, 4);
}

// A secondary arm grows out of the forearm. The small hand flexes around
// the main extensor, then opens against it during the reach.
function graft(g: Sculpt, m: Anatomy, a: Arm, at: At) {
  const { s, opening, drive } = a;
  const twitch = sin(2 * m.cycle + s + 3 * opening + 0.49 * m.f);
  const flex = opening * 1.14 + 0.47 * twitch + 0.51 * drive;
  const hinge = at(0.28, 18 + 2 * twitch, 9),
    palm = at(0.65, 7 + twitch, 15);
  g.rod(at(0.06, 6, 3), hinge, 7.5, 4.6, marrow, 0.29);
  g.gem(hinge, 5.64, 5.35, 6.18, scar, 0.54, 5);
  g.rod(hinge, palm, 5.33, 3.4, scar, 0.22);
  g.gem(palm, 5.8, 4.88, 4.7, marrow, 0.77, 5);
  for (let j = 0; j < 4; j++) {
    const knuckle = at(0.48 + 0.093 * j, 6, 16);
    const finger = at(0.52 + 0.084 * j, -1, 17 + j * 0.4 + flex);
    g.rod(palm, knuckle, 2.6, 1.91, marrow, 0.62, 4);
    g.rod(knuckle, finger, 1.9, 1.38, marrow, 1.08, 4);
    g.rod(finger, at(0.52 + 0.074 * j, -5, 11 + 3 * flex), 1.42, 0, bone, 0.36, 4);
  }
  for (let j = 0; j < 4; j++) {
    const t = 0.06 + j * 0.22;
    const root = at(t, 9, -3);
    g.gem(root, 6.82 - j * 0.42, 6.24, 6.6, marrow, 0.21, 4);
    g.shard(root, at(t - 0.16, 18 - j, -8), 3.4, j === 2 ? bone : scar, 0.7, 4);
  }
}

// Overlapping skirts of black glass hang under gravity. Their attachment
// points follow the upper arm. The thin edges lag the opening of the wrist.
function mantle(g: Sculpt, m: Anatomy, a: Arm) {
  const { s, root, elbow, opening, drive, give } = a;
  const damaged = m.damage(s),
    fold = 1 - 0.64 * give;
  for (let j = 0; j < 5; j++) {
    const mount = lerp(root, elbow, 0.2 + j * 0.18);
    const sway = sin(m.cycle * 2 + 0.64 * j + s);
    const len = (59 + 6 * sin(j * 4) - 20 * damaged - 13 * opening) * fold;
    const knot = (t: number): V =>
      add(mount, [
        s * (4 + j * 1.7 + t * (10 + 4 * sway + 5 * opening) + 5 * sin(t * 3)),
        max(-mount[1] + 0.8, 1 - t * len),
        -6 - t * (12 + 7 * drive - 13 * opening),
      ]);
    for (let i = 0; i < 3; i++) {
      const base = knot(i * 0.26),
        tip = knot(i * 0.26 + 0.5);
      g.shard(base, tip, 6.6 - i * 1.2, (i + j) % 2 ? iron : royal, -0.33 - i * 0.24, 4);
      g.line(add(base, [s * 3, 1, 2]), tip, 0.64, shade(j === 0 || j === 4 ? gold : royal, 4.88 - 0.36 * i + opening));
    }
  }
}

function arm(g: Sculpt, m: Anatomy, a: Arm, form: BossForm) {
  const { root, elbow, wrist, s, opening, impact, give } = a;
  const pal = metal[form],
    edge = trim[form];
  const fast = form === 'ravager',
    flesh = form === 'amalgamation',
    torn = m.damage(s);
  const dim = -0.68 * give - 0.36 * torn,
    span = fast ? 0.8 : flesh ? 1.08 : 1;
  const at = boneFrame(elbow, wrist, s);
  const sinew = torn ? scar : tendon[form];
  // The elbow carries both the lower arm and the rear spur. A band of
  // contracting fibres stays visible on the inside as the arm turns over.
  g.rod(root, elbow, 15.25 * span, 13.3 * span, sinew, dim - 0.75, 7);
  g.gem(elbow, 14.46 * span, 14.5 * span, 13.85 * span, pal, 0.34 + dim, 6);
  // Here the upper arm points outward, so project the sky axis onto it.
  const upper = boneFrame(root, elbow, s, [0, s, 0]);
  for (let i = 0; i < 3; i++) {
    if (i === 1 && torn) continue;
    const t = -0.05 + i * 0.28;
    scale(g, upper, t, 0.48, (16.6 - i * 1.57) * span, (-13.5 + i) * span, i === 1 ? edge : pal, dim - 0.45);
    g.shard(upper(t + 0.16, 5, -9), upper(t + 0.32, 14, -17), 5.21 * span, tip[form], dim, 4);
  }
  // Split the visible outer bicep into three overlapping bundles. Keep
  // their insertions on the arm as its underside rotates into view.
  for (let j = -1; j <= 1; j++) {
    const height = (14 - Math.abs(j) * 2.25) * span;
    const p = upper(0.13, height, j * 6.22);
    const q = upper(0.85 - j * 0.07, height - 1, j * 7.1 + 3);
    g.shard(p, q, 4.46 * span, j ? pal : edge, dim + 0.56, 4);
  }
  for (let j = 0; j < 3; j++) {
    const p = add(root, [s * 3, -5 + j * 4, 10.7]);
    const q = add(elbow, [-s * 4, -4 + j * 3.15, 10.14]);
    const flex = add(lerp(p, q, 0.56), [-s, -2.8 - opening * 3, 3.3 - 0.27 * j]);
    g.rod(p, flex, 3.47, 4, sinew, 0.32 + dim, 4);
    g.rod(flex, q, 4, 2.48, edge, 0.23 + dim, 4);
    const start = lerp(root, elbow, 0.34 + j * 0.23);
    g.shard(start, add(start, [s * (7 + j), 14 - j, -12]), 6.93 - j * 0.54, pal, 0.58 + dim, 4);
  }
  const spur = add(elbow, [s * 5, 3, -6]);
  g.shard(spur, add(spur, [s * 13, 9 + 4 * opening, -14]), 6.34, edge, 0.48 + dim);
  g.rod(elbow, wrist, 14.12 * span, 9.09 * span, pal, dim, 7);
  g.rod(at(0.03, 0, 1), at(0.62, 1, 2), 13.6 * span, 12.12 * span, flesh ? marrow : basalt, 0.26 + dim, 6);
  g.gem(wrist, 10.13, 10.17, 9.99, pal, dim, 6);
  for (let j = 0; j < 3; j++) {
    const x = j === 1 ? 1 : j === 0 ? -8 : 7;
    const mid = at(0.46, x - 2, 10 - j + impact);
    g.rod(at(0.06, x, 7), mid, 4.11, 4.5, edge, 0.12 + dim, 4);
    g.rod(mid, at(0.98, x * 0.7, 5), 4.58, 2.17, sinew, dim - 0.65, 4);
  }
  scale(g, at, 0.08, 0.83, 11.21, -11, pal, dim - 0.38);
  if (form === 'tyrant' || fast) {
    scale(g, at, 0.01, 0.72, 11.25 * span, 13.32 * span, pal, dim);
    g.shard(at(0.03, 0, 11), at(0.72, 0, 16), 5.72 * span, fast ? frost : gold, dim + opening, 4);
    g.line(at(0.26, 0, 19.4 * span), at(0.71, 0, 16), 0.86, shade(edge, 6.75 + dim));
  }
  if (form === 'bulwark') guard(g, m, a, at);
  if (fast) sickle(g, m, a, at);
  if (form === 'tyrant') mantle(g, m, a);
  if (flesh) graft(g, m, a, at);
  hand(g, m, a, pal, edge, form);
}

export function limbs(g: Sculpt, m: Anatomy, form: BossForm) {
  for (const l of m.legs) leg(g, m, l, form);
  for (const a of m.arms) arm(g, m, a, form);
}
