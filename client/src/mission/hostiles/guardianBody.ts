// The articulated shell of a field guardian. The original suit's dimensions, packed ink
// ramps and attachment sites are shared by its plates, ribs and the cut ends of each nerve.
import type { BossForm } from '../../rules/enemies.ts';
import { iron, basalt, bone, gold, horn, scar, red, frost, royal, marrow } from './bossInk.ts';
import type { Anatomy } from './guardianPose.ts';
import { type Sculpt, type V, type Ramp, add, lerp, shade } from './guardianSculpt.ts';
import { colony, coronet, grasp, shield, sickle } from './guardianMantle.ts';
import { guardianHead } from './guardianHeads.ts';

const { cos, sin, PI, min, max } = Math;
const sides = [-1, 1] as const;
const skins: Record<BossForm, [Ramp, Ramp, Ramp]> = {
  bulwark: [basalt, red, iron],
  ravager: [iron, frost, bone],
  amalgamation: [marrow, scar, bone],
  tyrant: [iron, royal, gold],
};

// A keel and sloped shoulders over a broad attachment. The hidden bevel is visible from
// above or behind the animal, so the backs of the plates carry a different value.
function scute(g: Sculpt, a: V, b: V, c: V, crest: V, back: V, pal: Ramp, gain: number) {
  g.tri(a, b, crest, shade(pal, 5 + gain));
  g.tri(b, c, crest, shade(pal, 2 + gain));
  g.tri(c, a, crest, shade(pal, 4 + gain));
  g.tri(a, b, back, shade(pal, 2 + gain));
  g.tri(b, c, back, shade(pal, 1 + gain));
  g.tri(c, a, back, shade(pal, 3 + gain));
}

// Stagger the splints instead of sealing the front of the socket. The live, damageable
// organ sits in this opening. A break leaves a dark recess and severed tendons.
function collar(g: Sculpt, m: Anatomy, at: V, side: number, skin: Ramp, blood: Ramp, edge: Ramp) {
  const core = side === 0;
  const covered = core && (m.mask & 3) !== 3;
  const broken = core ? m.split > 0.55 : m.damage(side) > 0;
  const radius = core ? 15 : 13;
  const local = (x: number, y: number, z: number): V => add(at, [x, y, z]);
  g.gem(local(0, 0, -10), radius + 4, radius + 3, 12, broken ? scar : skin, -1.85, 7);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.18 * side) * PI) / 6;
    const rim = (r: number, d: number, z: number) => local(r * cos(a + d), r * sin(a + d), z);
    const rise = sin(a) * 0.93 - 0.56 * cos(a);
    const pal = broken ? (i % 4 === 0 ? marrow : scar) : i % 3 === 1 ? edge : skin;
    const length = broken ? radius - 5 + sin(i * 13) * 2 : radius - 1;
    const lo = rim(radius + 1, -0.28, -7),
      hi = rim(radius + 1, 0.28, -7),
      tip = rim(length, 0.2, broken ? 3 : 5);
    const root = rim(radius + 5 + sin(i * 4), 0, -4),
      keel = rim(radius + 2, 0, 1);
    scute(g, lo, hi, tip, keel, root, pal, rise - 0.32);
    const line = broken ? scar : blood;
    g.tri(keel, tip, rim(radius + 1, 0.22, 1), shade(line, broken ? 3 + sin(i * 3) : 5 + m.lift + 0.6 * m.pulse));
    if (broken) {
      const cut = rim(4 + sin(i * 8) * 2, -0.15 + sin(i) * 0.27, 2.7 + cos(i * 2) * 1.81);
      g.shard(tip, cut, 1.5, i % 3 ? scar : marrow, -0.51, 3);
    }
  }
  if (covered) {
    // Interleaved shutters from opposite ribs sit above the dormant core.
    g.gem(local(0, 0, 0), 13.7, 14.2, 7, iron, -1.28);
    for (const s of sides)
      for (let j = 0; j < 3; j++) {
        const y = 11 - j * 7;
        const a = local(13 * s, y, 2),
          b = local(11 * s, y - 9, 3),
          c = local(-2 * s, y - 10, 6);
        const d = local(s, y - 3, 9);
        scute(g, a, b, c, d, local(3 * s, y - 3, -3), skin, 0.65 - 0.32 * j);
        g.tri(a, d, lerp(a, b, 0.19), shade(edge, 5.3 - j * 0.5));
      }
  }
}

function ribs(g: Sculpt, m: Anatomy, form: BossForm, s: number) {
  const [skin, blood, edge] = skins[form],
    { p } = m;
  const slim = form === 'ravager',
    swarm = form === 'amalgamation',
    lord = form === 'tyrant';
  const damage = m.damage(s);
  const side = (x: number, y: number, z: number) => p(s * x, y, z);
  const metal = swarm ? bone : lord ? iron : skin;
  // A double row of overlapping, keeled ribs curves under the sternum. Each row
  // lifts slightly off the red membrane as the lungs fill or the core opens.
  for (let j = 0; j < 6; j++) {
    const lock = form === 'bulwark' ? shield(m, s, j) : 0;
    const tilt = (1.2 * m.breath + 0.5 * m.lift) * (1 - lock);
    const y = 93 - j * 7.8,
      w = (slim ? 31 : swarm ? 39 : 36) - j * 2.3 + tilt;
    const end = j === 0 ? 7 : j === 1 ? 11 : 14 + (m.mask === 3 ? 2 : 0);
    const depth = 19 + tilt + 6 * lock;
    const tip = side(end - (j < 2 ? 5 : 0) * lock, y - (lord ? 16 : 11) + 6 * lock, depth + 6 + sin(j * 0.57) * 3);
    const root = side(w - 6, y - 5, -9);
    const heel = side(w + 4 + 4 * lock, y + 3, 4 + 9 * lock);
    const angle = side(w - 2, y - 1 + 5 * lock, depth);
    const lip = side(w + 2, y - 3, 12);
    const lip2 = side(w - 9 + 3 * lock, y - 6 - 2 * lock, depth + 2);
    const boneShade = m.fall * -1.64;
    g.rod(root, lip, 5.2, 4.4, skin, -0.85 + boneShade, 4);
    scute(g, heel, lip2, tip, angle, root, metal, boneShade + 0.5 - j * 0.19);
    g.tri(angle, lip, heel, shade(metal, 4 + boneShade));
    g.tri(lip, angle, lip2, shade(skin, 2 + boneShade));
    g.line(lip2, tip, 0.67, shade(blood, 3.45 + 1.58 * m.lift + 0.62 * sin(j + m.cycle)));
    g.tri(angle, lerp(lip2, angle, 0.8), lerp(tip, angle, 0.19), shade(edge, 6.56 + boneShade));
    if (form === 'bulwark') {
      // Lapped shield plates rotate off a pinned rib and nest alongside the
      // lower edge of the socket. Keep the tip lateral to the exposed core.
      const hinge = side(w, y - 2, 13);
      const sweep = 1.42 - lock * 1.05;
      const crest = side(w + 19 * cos(sweep), y - 1 + 6 * lock, 16 + 13 * sin(1.68 - sweep));
      const corner = add(crest, [s * 4, -9, -4]);
      const base = side(w - 6, y - 11, 20 + 7 * lock);
      scute(g, angle, base, corner, crest, hinge, iron, 0.3 + lock * 0.51 - j * 0.28);
      g.tri(base, corner, lerp(crest, base, 0.69), shade(basalt, 3.5 + lock));
      g.line(angle, crest, 0.88, shade(red, 3.4 + lock * 3));
      g.line(crest, corner, 1.04, shade(bone, 4.3 + lock - j * 0.31));
    }
    if (lord || slim) g.shard(heel, side(w + 10 - j * 0.33, y + (lord ? 17 : 8), -6), 4, edge, -1 + tilt * 0.1, 4);
    if (swarm) g.shard(lip, side(w + 8, y + 4, 18), 2.9, marrow, 0.46, 3);
  }
  // Tensed fibers beneath the shell, and the torn free ends after a rupture.
  for (let j = 0; j < (slim ? 2 : 4); j++) {
    const x = 31 + j * 4.66;
    const snap = damage * (0.54 + 0.42 * sin(j * 14));
    const a = side(x + 4, 96, 20),
      b = side(x + 2, 79 - j * 2, 23);
    const c = side(22 + j * 5, 70 - j * 8 - 14 * snap + 2 * sin(j + m.cycle), 21 - 2 * j);
    const d = side(12 + j * 5 + sin(j + 2 * m.cycle) * 4, 54 - j * 8 - 8 * snap + 2 * cos(m.cycle + j), 16 - j * 3);
    const r = 3.23 - 0.34 * j;
    g.rod(a, b, r, r - 0.52, blood, -1, 4);
    g.rod(b, c, r - 0.52, r * 0.54, blood, -0.5, 4);
    if (!slim) g.rod(c, d, r * 0.54, 0.32, blood, -0.91, 4);
    g.line(add(b, [0, 0, 2]), add(c, [0, 0, 0.91]), 0.53, shade(blood, 4.5 + 0.55 * m.pulse));
  }
}

// The dorsal aspect carries the same wound state without painting a second set of
// targets. Paired shutters vent beside the vertebrae and shear away on that side.
function back(g: Sculpt, m: Anatomy, form: BossForm, s: number) {
  const [skin, blood, edge] = skins[form],
    { p } = m;
  const cut = m.damage(s),
    lord = form === 'tyrant',
    swarm = form === 'amalgamation',
    slim = form === 'ravager';
  const side = (x: number, y: number, z: number) => p(x * s, y, z);
  const gain = 0.38 * m.breath + 1.21 * m.lift - 1.2 * m.fall;
  for (let j = 0; j < 6; j++) {
    const y = 106 - 10 * j,
      w = 39 - 4 * j;
    const a = side(2, y, -25);
    const b = side(w, y + 2, -12);
    const tip = side(6 + j, y - 14, -31);
    const ridge = side(w * 0.43, y - 2, -31 + cos(j) * 3);
    scute(g, a, b, tip, ridge, side(12, y - 6, -10), j % 2 ? skin : iron, 0.3 + gain - j * 0.11);
    g.line(a, lerp(ridge, b, 0.74), 1.15, shade(blood, 4.6 + gain + sin(j * 2) * 0.67));
    g.shard(side(5, y, -24), side(12 + j * 1.5, y + 8, -38 - 3 * sin(j)), 4.34, j % 2 ? blood : edge, gain - 0.85, 4);
  }
  const port = side(40, 99, -17);
  g.gem(port, 16, 16, 10, cut ? scar : skin, -1.2);
  for (let j = 0; j < 5; j++) {
    const t = j * 6;
    const root = side(31, 108 - t, -19),
      a = side(43 + sin(j) * 2, 111 - t, -25);
    const tip = side(58 - 7 * cut - (j - 1) ** 2 * 0.6, 119 - t - 7 * cut, -16 + sin(j) * 3);
    g.rod(root, a, 2.71, 2.43, cut ? scar : blood, cut ? -1.51 : gain, 4);
    g.shard(a, tip, 4.8 - 1.36 * cut, cut ? marrow : skin, -0.3 + gain, 4);
    g.line(side(31, 109 - t, -22), side(43, 112 - t, -27), 0.71, shade(cut ? scar : blood, cut ? 2 : 6 + gain));
  }
  // The comb rakes backwards on the runner and fans over the vaulted red shell
  // of the Bulwark. Its broken bases survive the collapse on the same spine.
  const count = lord ? 4 : slim ? 4 : 7;
  for (let j = 0; j < count; j++) {
    const x = 4 + j * (lord || slim ? 7 : 5.25);
    const y = 100 + 7 * cos(1.41 * j) - j;
    const a = side(x, y, -13);
    const size = (1 - m.split * (0.24 + 0.34 * sin(j + 1) ** 2)) * (1 - 0.47 * cut * min(1, j * 0.33));
    const dx = slim ? 12 + 3 * j : lord ? 5 + 8 * j : 5 + j * 2.7;
    const dy = slim
      ? 15 - j
      : lord
        ? 21 - j * 1.4
        : swarm
          ? 25 + sin(j * 9) * 5
          : 44 + sin(2.1 * j + s * 0.4) * 11 - 3 * j;
    const dz = slim ? 48 + 6 * j : lord ? 26 + 4 * j : 21 + 8 * cos(j * 4);
    const lift = slim
      ? sickle(m, s, j + 1)
      : lord
        ? coronet(m, s, j + 3)
        : swarm
          ? colony(m, j * 0.52 + s).reach
          : shield(m, s, 6 - j);
    const tilt = slim ? -0.23 + 0.94 * lift : lord ? 0.65 * lift : swarm ? -0.31 + 0.7 * lift : 0.3 - 1.06 * lift;
    const wing = slim ? 23 * lift : lord ? 12 * lift : swarm ? 8 * lift : -dx * lift * 0.51;
    const tip = side(
      x + (dx + wing) * size,
      y + (dy * cos(tilt) + dz * sin(tilt)) * size,
      -13 - (dz * cos(tilt) - dy * sin(tilt)) * size,
    );
    const r = 4.8 + 1.8 * cos(j + 1) + 1.59 * size;
    g.shard(a, tip, r, blood, gain + j * 0.04);
    if (j % 2 === 0)
      g.shard(lerp(a, tip, 0.1), add(lerp(a, tip, 0.79), [1, 0, -5]), r * 0.51, swarm ? marrow : skin, gain, 4);
  }
}

// Fans are rooted in the same shifting shoulder blade as the striking arm. The
// external needles of a Tyrant form two arcs and close on the socket under load.
function mantle(g: Sculpt, m: Anatomy, form: BossForm, s: number) {
  const [skin, blood, edge] = skins[form];
  const at = s === -1 ? m.left : m.right;
  const cut = m.damage(s);
  const side = (x: number, y: number, z: number) => m.p(s * x, y, z);
  const root = side(44, 93, 2);
  const reach = (1 - 0.72 * cut) * (1 - 0.61 * m.split);
  const spark = 0.54 * m.breath + m.lift;
  g.gem(root, 23, 19 - 6 * m.fall, 20, skin, -0.61, 7);
  g.rod(side(21, 94, -4), root, 19, 16, skin, -0.21);
  g.rod(root, at, 17, 12, cut ? scar : blood, -1.58, 7);
  for (let j = 0; j < 3; j++) {
    const a = side(25, 86 - j * 5, 25),
      b = add(at, [-6 * s, -9 - j * 4, -2]);
    g.rod(a, b, 2, 3.3, blood, -0.39 + j * 0.29, 4);
    g.line(add(a, [0, 0, 1.73]), add(b, [0, 0, 2.71]), 0.6, shade(blood, 5 + spark));
  }
  for (let j = 0; j < 5; j++) {
    const x = 26 + j * 8;
    const y = 105 - j * 1.34;
    const fan = side(x, y, 9);
    let tip: V;
    let r = 7.32 - 0.4 * j;
    if (form === 'ravager') {
      const flip = sickle(m, s, j);
      const angle = 0.15 + flip * 1.14;
      const fanAngle = 0.24 + (0.73 - 0.16 * j) * flip;
      const ray = (48 - j * 1.42) * reach;
      const out = ray * sin(angle);
      tip = side(x + out * cos(fanAngle), y + out * sin(fanAngle), 9 - ray * cos(angle));
      // The hooked edge folds back over the shoulder on the return stroke.
      const beak = side(
        x + out * cos(fanAngle) - 9 * reach,
        y + out * sin(fanAngle) + 13 * reach,
        9 - ray * cos(angle) - 11 * reach,
      );
      g.shard(lerp(fan, tip, 0.81), beak, 4.4 * reach, frost, 0.27 + flip, 4);
      g.tri(tip, beak, lerp(fan, tip, 0.57), shade(bone, 4 + 2 * flip));
    } else if (form === 'tyrant') {
      const wave = coronet(m, s, 4 + j);
      const spread = 0.86 - 0.12 * j + 0.81 * wave;
      tip = side(x + 28 * cos(spread) * reach, y + 28 * sin(spread) * reach, 5 - 7 * wave);
    } else if (form === 'amalgamation') {
      const clutch = colony(m, s * 2.44 + j * 0.51);
      tip = side(x + (17 + 8 * clutch.grip) * reach, y + (4 + 14 * clutch.reach) * reach, -6 + 12 * clutch.grip);
      r = 5;
    } else {
      const lock = shield(m, s, 4 - j);
      const arc = 1.18 - j * 0.14 + 0.83 * lock;
      const length = (38 + 4 * cos(2.1 * j + s)) * reach;
      tip = side(x + length * cos(arc), y + length * sin(arc), 9 + (14 * lock - 13) * reach);
      r += 2;
    }
    g.shard(fan, tip, r * (1 - 0.44 * cut), skin, 0.74 - 0.27 * j);
    g.shard(add(fan, [0, 0, 4]), lerp(fan, tip, 0.95), r * 0.56, blood, spark - 0.54, 4);
    if (!cut) g.line(add(fan, [0, 2, 4]), tip, 1, shade(edge, 5.3 + 0.73 * sin(j)));
    if (form === 'tyrant' && j < 4) {
      const wave = coronet(m, s, j + 5);
      const lag = coronet(m, s, j + 6.55);
      const angle = 1.41 - 0.18 * j + 0.59 * lag;
      const radius = (26 - 1.31 * j) * reach;
      const y = 124 - j * 3.11 + wave * 17;
      // Each floating point travels on an arched, double-jointed rail. The
      // first pivot stays in the pauldron when the damaged pins retract.
      const socket = side(36 + 6 * j, 102 - 2 * j, -4);
      const knuckle = side(40 + 7 * j + 4 * wave * reach, 101 + (15 - 2 * j + 10 * wave) * reach, -12 + 5 * lag);
      const root = side(
        36 + 6 * j + (11 + 3 * j + 7 * wave) * reach,
        100 - 2 * j + (y - 100 + 2 * j) * reach,
        -9 + 16 * lag * reach,
      );
      g.rod(socket, knuckle, 6, 3.4, iron, 0.52, 4);
      g.rod(knuckle, root, 3.8, 2.73, royal, 0.71 + wave, 4);
      g.gem(knuckle, 4, 4, 4, gold, 0.18, 4);
      g.line(add(knuckle, [0, 0, 3.4]), add(root, [0, 0, 2.45]), 0.92, shade(gold, 5.4 + wave));
      const end = add(root, [s * radius * cos(angle), radius * sin(angle), radius * (0.43 - 0.74 * wave)]);
      g.shard(root, end, 5.12 * reach, royal, 0.91 + lag);
      g.shard(root, lerp(root, end, 0.41), 4.83 * reach, gold, 0.67 + wave, 4);
      g.line(lerp(root, end, 0.17), end, 1.21 * reach, shade(royal, 6.53 + wave));
    }
  }
  collar(g, m, at, s, skin, blood, edge);
}

/** Layer the load path between the two independently posed sockets. In particular
 * the skull can recoil far enough during a strike to reveal the whole breastbone. */
function keel(g: Sculpt, m: Anatomy, form: BossForm) {
  const [skin, blood, edge] = skins[form];
  const slim = form === 'ravager',
    lord = form === 'tyrant',
    swarm = form === 'amalgamation';
  const start = add(m.core, [0, 0, -9]),
    base = add(m.head, [0, 0, 2]);
  const middle = lerp(start, base, 0.47);
  g.gem(middle, slim ? 16 : 23, 17, 14, blood, -1.82, 6);
  for (const s of sides) {
    const root = (i: number, x: number, z: number) => add(lerp(start, base, i), [s * x, 0, z]);
    for (let j = 0; j < 4; j++) {
      const h = 0.36 + j * 0.145;
      const dark = root(h, 1.4, 14);
      const tip = root(h - 0.12, 1, 17);
      const heel = root(h + 0.27, 22 + 2 * j, 1);
      const edgePoint = root(h + 0.07, 18, 6);
      const crest = root(h + 0.08, 9, 15.3 + sin(j * 3));
      scute(g, heel, edgePoint, tip, crest, dark, skin, 0.68 - j * 0.29);
      g.tri(crest, tip, lerp(tip, edgePoint, 0.25), shade(edge, 5.6 - 0.31 * j));
      g.tri(crest, heel, lerp(crest, edgePoint, 0.33), shade(blood, 3.96 + 0.65 * m.lift));
    }
    // Free lower keel below the core wraps over the front hips. The
    // innermost plate stays behind the lower rim of the live organ.
    const at = (x: number, y: number, z: number) => add(m.core, [x * s, y, z]);
    for (let j = 0; j < 3; j++) {
      const w = (lord ? 27 : slim ? 19 : 25) - 4 * j;
      const y = -7 - j * 5;
      const root = at(w, y, -23);
      const upper = at(w + 1, y + 8, -19);
      const toe = at(2, y - 10, -5 - j * 2);
      const ridge = at(11, y - 4, -1 - j * 2);
      scute(g, root, upper, toe, ridge, at(9, y, -16), swarm ? scar : skin, 0.44 - j * 0.49);
      g.line(ridge, upper, 0.85, shade(j ? blood : edge, 4.5 + 0.45 * j));
      if (!slim) g.shard(root, at(w - 6, y - 13, -14), 4.3, j === 2 ? edge : skin, 0.2 - j * 0.41, 4);
    }
  }
  g.line(add(middle, [0, -6, 14]), add(base, [0, 0, 14]), 1, shade(blood, 5.1 + m.lift));
}

// The dorsal volume is carried at the rear hip, under the raised scapulae.
// The soft sack pumps under its plates. The runner sheds the lower plates and
// bears a bifurcated spine, the Tyrant a set of long sliding vanes.
function haunch(g: Sculpt, m: Anatomy, form: BossForm) {
  const [skin] = skins[form];
  // With the forelimbs down, the sprung back settles into the soft belly.
  // Flex at the vertebrae without disturbing the six limb joints.
  const p = (x: number, y: number, z: number) => m.p(x, y, z + max(0, -z - 16) * 0.52 * m.fall);
  const swell = 0.8 * m.breath + 1.43 * m.lift;
  if (form === 'amalgamation') {
    g.gem(p(0, 75, -31), 35, 35 - 9 * m.fall, 31 + swell, scar, -0.32, 9);
    g.gem(p(0, 88, -42), 24, 27 - 8 * m.fall, 24 + swell, marrow, -0.87, 7);
    for (let i = 0; i < 6; i++) {
      const t = 0.93 * i;
      const y = 64 + i * 7;
      const r = 10 + 2.3 * sin(i * 3 + m.cycle);
      const x = 14 * cos(i * 5);
      g.gem(p(x, y, -55 + swell * sin(t)), r, r * 0.81, r, scar, -0.4 + 0.51 * sin(i), 5);
    }
  } else if (form === 'bulwark') {
    g.gem(p(0, 85, -30), 34, 34 - 9 * m.fall, 29, iron, -0.21, 9);
    g.gem(p(0, 60, -24), 24, 24, 24, basalt, -0.52, 7);
  } else {
    g.gem(p(0, 79, -20), 24, 31, 19, skin, -0.69, 7);
  }
  for (const s of sides) {
    const side = (x: number, y: number, z: number) => p(s * x, y, z);
    switch (form) {
      case 'bulwark': {
        for (let i = 0; i < 5; i++) {
          const lock = shield(m, s, i + 1);
          const y = 106 - i * 10 + 7 * lock;
          const width = 32 - i * 1.8 + 7 * lock;
          const z = -46 - 14 * sin(i * 0.74) - 8 * lock;
          const root = side(width * 0.23, y + 9, z + 4);
          const flank = side(width + 2, y, -18);
          const point = side(5, y - 10, z - 3);
          const ridge = side(18, y + 3, z - 1);
          scute(g, root, flank, point, ridge, side(17, y, -27), i % 2 ? basalt : iron, 0.93 - 0.21 * i);
          g.tri(root, lerp(root, flank, 0.47), ridge, shade(iron, 6));
          g.line(ridge, lerp(ridge, flank, 0.75), 0.89, shade(red, 5.8 + swell * 0.5));
          const edge = side(7, y - 1, z + 5);
          g.shard(edge, side(9 + i * 3, y + 12 - i * 3, z - 17 + 11 * m.split), 6 - i * 0.41, red, 0.28, 4);
          g.shard(side(21, y + 1, z + 9), side(40 - i + 11 * lock, y + 17 - 13 * lock, z), 6.1, iron, 0.46, 4);
        }
        break;
      }
      case 'amalgamation': {
        for (let j = 0; j < 5; j++) {
          const y = 98 - j * 9;
          const root = side(31, y, -21);
          const bend = side(25 + 2 * sin(j + m.cycle), y + 5, -53);
          const end = side(6, y - 8, -60 - swell);
          g.rod(root, bend, 4, 5, j % 2 ? marrow : scar, 0.3, 4);
          g.rod(bend, end, 5.3, 1.79, j % 2 ? bone : marrow, 0.38, 4);
          g.shard(bend, side(28 + j * 2, y + 11, -60 + swell), 5.1, marrow, 0.61, 4);
        }
        // Half-submerged face under the trailing web of bone.
        const flex = colony(m, s * 3.4);
        const drift = 9 * flex.reach - 3;
        grasp(g, m, side(24, 89 + drift, -47), s, s, true);
        const face = side(16 + 3 * s, 101 + drift + 3 * s, -57 - swell);
        g.gem(face, 9, 11, 10, marrow, 1.56);
        g.gem(add(face, [0, -6, -6]), 4, 1.94 + 3.12 * flex.grip, 4, horn, -2.85, 5);
        for (const d of sides) {
          const eye = add(face, [d * 3, 0.3, -8.6]);
          g.gem(eye, 2.31, 2.2, 2, horn, -2.52, 4);
          g.line(add(eye, [0, 0, -1.9]), add(eye, [d, -0.68, -1.9]), 0.83, shade(bone, m.active * 8));
        }
        break;
      }
      case 'ravager': {
        const arch = side(16, 83, -23);
        const spread = sickle(m, s, 6);
        const spur = side(20 + 12 * spread, 76 + 12 * spread, -53);
        const end = side(4 + 27 * spread, 81 + 18 * spread, -80 + 19 * m.split);
        g.rod(arch, spur, 12, 8, iron, 0.2, 5);
        g.shard(spur, end, 8.4, frost, 1, 5);
        g.shard(add(spur, [0, 4, 2]), lerp(spur, end, 0.91), 5.7, iron, 0.34);
        for (let j = 0; j < 3; j++) {
          g.shard(lerp(arch, spur, 0.39 * j), side(31 + j, 62 + j * 3, -43 - j * 6), 5, frost, -0.41 + j * 0.26, 4);
        }
        break;
      }
      case 'tyrant': {
        for (let j = 0; j < 4; j++) {
          const x = 6 + j * 7;
          const wave = coronet(m, s, 8 + j);
          const z = -43 - 11 * wave;
          const top = side(x, 98 - j * 3, z + 19),
            a = side(x - 6, 79, z + 2);
          const end = side(x + j * 2 + (9 + j * 2) * wave, 24 + 8 * j + 15 * wave * wave, z - 4 - j * 3 - 18 * wave);
          end[1] = max(2, end[1] - (45 - 4 * j) * m.fall);
          const ridge = side(x, 76, z - 3);
          scute(g, top, side(x + 6, 77, z + 1), end, ridge, a, j % 2 ? iron : royal, 0.23 - 0.08 * j);
          g.line(ridge, end, 1, shade(j % 2 ? royal : gold, 5.3 + 0.34 * swell));
          g.tri(ridge, a, top, shade(royal, 4));
          g.tri(ridge, a, end, shade(iron, 3));
        }
        break;
      }
    }
  }
}

export function body(g: Sculpt, m: Anatomy, form: BossForm) {
  const { p } = m;
  const [skin, blood, edge] = skins[form];
  const width = form === 'ravager' ? 22 : form === 'amalgamation' ? 32 : 27;
  // Dressed over the same rooted abdomen, vaulted shoulder span and paired
  // sockets as the 208 × 172 Bulwark export. All distances are rig pixels.
  g.gem(p(0, 60, -5), width, 24 - 11 * m.fall, 23, blood, -1.38, 8);
  g.gem(p(0, 89, -3), 43, 26 - 10 * m.fall, 22, skin, -0.42, 8);
  g.rod(p(0, 60, -3), p(0, 92, -5), width - 5, 31, skin, -1.35, 8);
  g.rod(p(0, 58, -2), m.core, 17, 14, blood, -1, 7);
  for (let i = 0; i < 5; i++) {
    const y = 43 + 7 * i;
    g.rod(p(-11 - i * 2, y, 9), p(11 + i * 2, y, 9), 5, 5, iron, -0.4, 5);
    const vert = p(0, 51 + 12 * i, -24);
    g.gem(vert, 8 - i * 0.36, 7, 7, skin, 0.12, 5);
    g.shard(vert, p(0, 61 + 12 * i, -41 + 3 * cos(i)), 5.5, blood, 0.34, 4);
  }
  const chest = add(m.core, [0, 0, -6]);
  g.rod(p(0, 80, 11), m.head, 15, 13, skin, -0.26);
  g.rod(chest, m.head, 10, 17, skin, -0.74, 6);
  for (const s of sides) {
    ribs(g, m, form, s);
    back(g, m, form, s);
    mantle(g, m, form, s);
  }
  haunch(g, m, form);
  keel(g, m, form);
  collar(g, m, m.core, 0, skin, blood, edge);
  guardianHead(g, m, form);
}
