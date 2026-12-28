// The faces follow the articulated skull, including the nod, jaw and final impact.
// Their crests and the colony's remaining hosts have their own recovery on that clock.
import type { BossForm } from '../../rules/enemies.ts';
import { basalt, bone, frost, iron, flare, gold, horn, marrow, red, royal, scar, bile } from './bossInk.ts';
import { colony, coronet, grasp, shield, sickle } from './guardianMantle.ts';
import type { Anatomy } from './guardianPose.ts';
import { type Sculpt, type V, add, lerp, shade } from './guardianSculpt.ts';

const { abs, cos, sin, PI, max } = Math;
const sides = [-1, 1] as const;

// Six independently nested pupils sit in the same sockets as the original undercut
// brow. The inner pair stays bright a little longer in a hit or a dying gasp.
function eyes(g: Sculpt, m: Anatomy, runner: boolean, s: number) {
  const blink = m.action === 'idle' ? max(0, 1 - abs(m.t - 0.68) * 27) : 0;
  const bright = m.active * (1 - 0.74 * blink) * (1 - 0.64 * m.hit);
  const at = (x: number, y: number, z: number) => m.skull(x * s, y, z);
  for (let j = 0; j < 3; j++) {
    const x = 4 + j * 3.49,
      y = -0.47 + j * 1.41,
      z = 23.8 - j * 1.45;
    const center = at(x, y, z);
    const width = 1.42 - j * 0.16;
    g.gem(center, 2.82, 2.9, 2.12, horn, -3, 4);
    if (bright > 0.04) {
      const glass = at(x, y, z + 2);
      const lum = shade(runner ? frost : flare, 4.8 - j * 0.45 + bright * 2 + m.lift);
      const top = at(x + 0.82, y + width * bright, z + 2.1);
      const bottom = at(x - 0.82, y - width * bright, z + 2.1);
      g.tri(top, bottom, at(x - width, y, z + 2.6), lum);
      g.tri(top, bottom, at(x + width, y + 0.21, z + 2.4), shade(iron, 5 + bright * 3));
      g.line(glass, top, 0.38, shade(flare, 7.41));
    }
  }
}

// The runners show a hooked beak between narrow blades. On a Bulwark, the jaw
// opens inside fixed ivory tusks and a broken guard under each cheek.
function skull(g: Sculpt, m: Anatomy, runner: boolean) {
  const h = m.skull,
    skin = runner ? iron : basalt,
    vein = runner ? frost : red;
  const clamp = runner ? 0.5 * (sickle(m, -1, 0) + sickle(m, 1, 0)) : shield(m, 0, 2);
  const gape = runner
      ? Math.min(1, 0.55 * m.jaw + 0.57 * clamp) * (1 - 0.81 * m.impact)
      : Math.min(1, m.jaw + 0.21 * (1 - clamp)) * (1 - 0.99 * clamp * (1 - m.rage)),
    heat = m.lift + 0.66 * m.rage,
    over = 1 - 0.46 * m.split;
  const snout = runner ? 7 : 1;
  g.gem(h(0, 2, 5), 18, 18, 17, skin, 0.52, 8);
  g.gem(h(0, -2, 13), 15.7, 13.5, 12, horn, -1.65, 8);
  g.gem(h(0, -9 - gape * 2, 17), 10, 6.8 + gape * 4, 10, scar, -3.45);
  const jaw = h(0, -13 - 8 * gape, 25 + snout * 0.43);
  g.gem(jaw, 9.5, 4.15, 6.1, skin, 0.14);
  for (const s of sides) {
    const at = (x: number, y: number, z: number) => h(s * x, y, z);
    // Furrowed brow runs from the nose bridge over the orbits to the temporal horns.
    const nose = at(0, 1.5, 27 + snout),
      temple = at(16, 7, 15),
      brow = at(6, 3.6, 24),
      bridge = at(0, 17, 14);
    const split = at(6, 11, 19);
    g.tri(bridge, nose, split, shade(skin, 5 - s * 0.8));
    g.tri(nose, brow, split, shade(bone, 4.75 - s * 0.74));
    g.tri(temple, brow, split, shade(iron, 4 - s));
    g.tri(temple, at(11, 16, 8), split, shade(skin, 5 - s));
    g.tri(temple, at(14, 5, 16), brow, shade(bone, 6));
    g.tri(split, bridge, at(11, 16, 8), shade(skin, 5.72));
    g.line(at(6, 3.6, 24.4), at(12.5, 6.2, 18.5), 0.8, shade(vein, 5.4 + heat));
    g.shard(at(14, -2, 12), at(26, 9, 14), 5.82, skin, 0.42, 4);
    g.shard(at(12, -2, 15), at(8, -11, 24), 5.07, bone, 0.26, 4);
    g.shard(at(8, 0, 9), at(24, 10, 2), 6, vein, -0.69 + heat);
    eyes(g, m, runner, s);
    // Cheek hinge, raised palate and a second staggered row attached to the chin.
    const hinge = at(12, -6, 13);
    const chin = at(7, -12 - gape * 8, 24 + snout * 0.36);
    g.rod(hinge, chin, 4.5, 2.6, skin, -0.12);
    g.rod(hinge, at(10 + 2 * gape, -9 - 5 * gape, 19), 2.4, 1.1, scar, 0.12, 4);
    g.shard(chin, at(5, -20 - gape * 6.6, 22 + snout * 0.4), 2.75, skin, 0.3, 4);
    for (let i = 0; i < 3; i++) {
      const x = 1.64 + i * 2.62,
        z = 28 + snout * 0.45 - i * 0.54;
      const length = i === 2 ? 8.3 : 3.65;
      g.shard(at(x, -6.06, z), at(x - 0.88, -6.5 - length - 0.95 * gape, z + 1.67), 1.88 - i * 0.21, bone, 1.41, 4);
      g.shard(at(x - 0.6, -12 - 8 * gape, z), at(x - 0.32, -9.33 - 8 * gape, z + 0.68), 1.44, bone, 0.71, 3);
    }
    // Thick lower canine and a cutting edge carried by the open mandible.
    const a = at(14, -5, 17);
    const flex = runner ? sickle(m, s, 0) : shield(m, s, 1);
    const angle = runner ? 1.24 * flex - 0.21 : 0.51 - 0.91 * flex;
    const b = at(16 + 11 * sin(angle), -6 - 10 * cos(angle), 22 + 3 * flex);
    const c = runner
      ? at(2 + 23 * flex, -21 + 10 * flex, 40 - 9 * flex)
      : at(6 + 11 * (1 - flex), -22 + 7 * flex, 28 + 7 * flex);
    g.rod(a, b, 4, 2.53, bone, 0.56);
    g.shard(b, c, 2.79, bone, 0.84, 4);
    g.line(add(a, [0, 0, 3.2]), b, 0.57, shade(bone, 7));
    if (runner) {
      for (let j = 0; j < 4; j++) {
        const base = at(8 + j * 1.7, 7 + j, 8 - j * 3);
        const spread = sickle(m, s, j + 0.72);
        const angle = 0.25 + 0.97 * spread;
        const rake = 0.98 - 0.22 * j;
        const length = (58 - j * 1.9) * over;
        const tip = at(
          8 + j * 1.7 + length * sin(angle) * cos(rake),
          7 + j + length * sin(angle) * sin(rake),
          8 - j * 3 - length * cos(angle),
        );
        g.shard(base, tip, 7 - j * 0.58, j ? iron : bone, 0.27);
        g.shard(add(base, [0, 0, 5]), lerp(base, tip, 0.9), 5.1 - j * 0.62, frost, 0.65 + heat);
        g.line(add(base, [0, 3, 6]), tip, 0.67, shade(frost, 6.66));
      }
    } else {
      const hornBase = at(10, 11, 5),
        hornTip = at(11 + (23 - 12 * flex) * over, 12 + (16 + 12 * flex) * over, -16 + 12 * flex);
      g.shard(hornBase, hornTip, 7.6, basalt, 0.61);
      g.shard(at(10, 12, 11), lerp(hornBase, hornTip, 0.81), 4.72, red, heat - 0.1);
      g.shard(at(7, 8, 15), at(15, 21, -1), 4.41, bone, 0.11);
    }
  }
  g.gem(h(0, -4, 24 + snout * 0.4), 7, 5, 5, skin, 0.53, 5);
  g.shard(h(0, 9, 19), h(0, runner ? -11 : -7, 32 + snout), 4.3, bone, 0.35);
  g.shard(h(0, 10, 9), h(0, runner ? 30 : 21, -5), 5.4, vein, 0.69);
}

// The faceplate is folded around the keel, from the dark undercut at the
// neck out to the beveled rim. Both sides meet at a single bronze cutting edge.
function mask(g: Sculpt, m: Anatomy) {
  const h = m.skull,
    heat = m.lift + m.rage * 0.8;
  const brow = h(0, 12, 26),
    beak = h(0, -22, 19),
    ridge = h(0, 30, 8),
    chin = h(0, -21, 5);
  const seam = h(0, -3, 31);
  // The spire counter-tilts as the mask looks up. Keep the fan readable
  // in silhouette through the high point of the casting pose.
  const nod = h(0, 0, 1)[1] - h(0, 0, 0)[1];
  g.gem(h(0, 5, 2), 22, 24, 20, iron, -0.72, 8);
  for (const s of sides) {
    const at = (x: number, y: number, z: number) => h(x * s, y, z);
    const cheek = at(17, -4, 15),
      eye = at(15, 9, 17),
      peak = at(17, 20, 2),
      ear = at(25, 17, -8);
    const under = at(8, -16, 10);
    g.tri(brow, ridge, eye, shade(iron, 4 - s));
    g.tri(brow, eye, seam, shade(horn, 3.4 - s));
    g.tri(eye, peak, ridge, shade(royal, 3.2 - s));
    g.tri(eye, ear, peak, shade(gold, 5.3 - s));
    g.tri(eye, ear, cheek, shade(iron, 3 - s));
    g.tri(eye, cheek, seam, shade(royal, 2.2 - s));
    g.tri(beak, cheek, seam, shade(iron, 4 - s));
    g.tri(beak, cheek, under, shade(horn, 1.5));
    g.tri(beak, under, chin, shade(gold, 2.38));
    g.tri(chin, under, ear, shade(iron, 2.41 - s));
    g.tri(cheek, ear, under, shade(royal, 2.7));
    g.line(beak, cheek, 1.2, shade(gold, 5.5 - s));
    g.line(eye, peak, 1.29, shade(gold, 6 - s));
    g.shard(cheek, at(26, 8, 3), 3.4, royal, 0.37 + heat, 4);
    const cut = at(2, -1, 31.6);
    const slit = at(10, 4, 25.7);
    const end = at(19, 11, 14.7);
    const glow = shade(royal, m.active * 6.83 + 1.44 * heat);
    const lower = at(7, -1.5, 27.8);
    const plate = at(14, 9, 23.2);
    g.tri(cut, slit, lower, shade(royal, m.active * 5.34 + heat));
    g.tri(cut, slit, plate, shade(royal, m.active * 6.2 + heat));
    g.tri(plate, slit, end, shade(iron, 5.2));
    g.tri(plate, slit, lower, glow);
    g.tri(plate, at(6, 2, 29), cut, shade(royal, m.active * 7.3));
    const pupil = at(6, 1.65, 29.2);
    g.gem(pupil, 2.6, 2.38, 1.84, royal, -0.33 + 2.1 * m.active, 5);
    g.line(add(pupil, [0, -2, 1.8]), add(pupil, [0.25 * s, 2.5, 1.7]), 1.23, shade(royal, m.active * 8));
    g.line(cut, slit, 0.66, shade(royal, 7.6 * m.active));
    g.line(slit, end, 0.86, glow);
    // Stepped horns pivot inwards during a lock, then settle towards the broken side.
    for (let i = 0; i < 4; i++) {
      const root = at(5 + i * 5, 13 - i * 2, 5 - i * 4);
      const drop = m.damage(s) * i * 0.19 + 0.51 * m.split;
      const wave = coronet(m, s, i + 1);
      const angle = 0.17 + i * 0.23 + wave * 0.48;
      const advance = coronet(m, s, i + 2);
      const length = (43 - i * 3) * (1 - drop * 0.53);
      const tip = at(
        7 + 4 * i + length * sin(angle),
        13 - i * 2 + length * cos(angle) - 10 * drop,
        -8 - i * 5 - 8 * advance + 48 * nod,
      );
      g.shard(root, tip, 7.5 - i * 0.4, royal, 0.37 + wave * 0.78);
      g.shard(add(root, [0, 0, 4]), lerp(root, tip, 0.9), 5.5 - i * 0.4, iron, 0.43);
      g.line(add(root, [0, 1, 8]), tip, 1.24 - i * 0.19, shade(gold, 6 + wave * 1.7));
    }
  }
  g.line(beak, seam, 1.45, shade(gold, 6.2));
  g.line(seam, brow, 1.46, shade(gold, 7));
  g.line(brow, ridge, 1.68, shade(gold, 7.7));
  const wave = coronet(m, 0, 0);
  const rake = -0.14 - 0.34 * wave + 1.32 * nod;
  const spire = 43 - 18 * m.split;
  g.shard(h(0, 17, 9), h(0, 17 + spire * cos(rake), 9 + spire * sin(rake)), 5, gold, 0.43 + 0.81 * wave);
  g.shard(h(0, 17, 13), h(0, 17 + spire * 0.66 * cos(rake), 13 + spire * 0.66 * sin(rake)), 4.2, iron, 0.82);
}

// Grown through the same dorsal keel as the collector's second shoulders.
// Each fused passenger has a separate breath, jaw and hand-closing offset.
function passenger(g: Sculpt, m: Anatomy, root: V, s: number) {
  const center = s === 0;
  const clock = 2 * m.cycle + s * 2.74;
  const { reach: lift, grip } = colony(m, s * 2.6);
  const slump = 0.39 * m.kneel + 0.61 * m.fall;
  const wounded = center ? (m.damage(-1) + m.damage(1)) * 0.5 : m.damage(s);
  const reach = (1 - 0.71 * wounded) * (1 - 0.94 * m.split);
  const clutch = grip * reach;
  const stretch = (center ? 1.31 : 1) * reach;
  const pitch = 0.83 + 1.33 * slump - 0.71 * lift;
  const length = 11 + (5 + 11 * lift) * stretch;
  const neck = add(root, [s * (2 + 8 * grip + 3 * sin(clock)), length * cos(pitch), length * sin(pitch)]);
  const skull = add(neck, [s * 1.3, (7 + sin(clock + 2)) * cos(pitch), 7 * sin(pitch)]);
  g.rod(root, neck, 10, 6.61, marrow, -0.4);
  g.gem(skull, 7.6, 9, 7.7, marrow, 0.39);
  const mouth = add(skull, [0, -4.9 - 2.6 * clutch, 5.4]);
  g.gem(mouth, 3.76, 2.51 + 1.15 * clutch, 2.8, scar, -3, 4);
  for (const d of sides) {
    const socket = add(skull, [d * 3.1, -0.7, 6.62]);
    g.gem(socket, 2.45, 1.61, 1.57, horn, -3, 4);
    const light = add(socket, [0, 0, 1.3]);
    g.line(light, add(light, [d * 0.6, -0.91, 0]), 0.72, shade(bile, m.active * 7.42));
    g.rod(add(socket, [d * 1.2, -1.71, -0.5]), add(mouth, [d * 3.2, -1, 1]), 1.62, 1.1, bone, 0.1, 4);
    grasp(g, m, root, s, d);
  }
}

// Interlocking annuli enclose a recessed throat. Under load the inner whorl
// counter-rotates and spreads apart, revealing the smaller inner cutting teeth.
function throat(g: Sculpt, m: Anatomy) {
  const h = m.skull;
  const stretch = colony(m, 0);
  const open = (0.14 + 0.56 * stretch.reach + 0.22 * m.rage + 0.22 * m.lift + 0.21 * m.burst) * (1 - 0.7 * m.split);
  const y = 10 + 17 * open;
  const thrust = 18 * stretch.grip * (1 - m.split) + 6 * m.rage;
  const width = 17 + 9 * open;
  // The ring shares its boundary vertices. One continuous traveling wave
  // deforms both sides of each gum, with the inner lip trailing the outer.
  const ring = (angle: number, r: number, z: number) => {
    const pulse = sin(3 * angle - 2 * m.cycle + 7 * open - 2 * r + 4 * stretch.grip);
    const bulge = 1 + 0.117 * pulse;
    const rise = sin(angle) * r * bulge;
    const depth = (1.34 - r) * thrust;
    return h(
      cos(angle) * r * width * bulge,
      rise * (rise < 0 ? Math.min(y, 18) : y) + 2 * open,
      z + depth + 2.63 * pulse,
    );
  };
  g.gem(h(0, 0, 5), 26, y + 6, 16, scar, -2.31, 9);
  const step = PI / 11;
  const twist = 0.43 * open - 0.15 * stretch.grip;
  // Recessed palate follows the lunging tooth ring. Teeth stay rooted as
  // the annulus thrusts out of the jaw.
  g.gem(h(0, 0, 15 + thrust * 0.48), width * 0.75, y * 0.67, 9, scar, -3.3, 8);
  for (let i = 0; i < 22; i++) {
    const t = i * step + twist;
    const inside = t - 1.6 * twist;
    const base = ring(t, 1, 24 + 1.5 * sin(3.94 * i));
    const root = ring(t, 1.17, 10);
    const inner = ring(inside, 0.69, 21);
    const lip = ring(t + step, 1, 24 + 1.5 * sin(3.94 * ((i + 1) % 22)));
    const next = ring(t + step, 1.17, 10);
    g.tri(root, base, lip, shade(marrow, 3.9 + sin(t) - cos(t)));
    g.tri(root, next, lip, shade(scar, 3.1 + sin(t) - cos(t)));
    g.tri(base, lip, inner, shade(marrow, 2.3 + sin(t)));
    g.tri(lip, inner, ring(inside + step, 0.69, 21), shade(scar, 1.8 + sin(t)));
    g.rod(base, lip, 3.64, 3.21, marrow, 0.58 * cos(i * 3), 4);
    g.shard(base, ring(t + 0.07, 0.46 + open * 0.19 + 0.09 * sin(i * 3.77), 27), 2.68, bone, 0.89, 4);
    g.shard(inner, ring(inside - 0.16, 0.11 + 0.36 * open, 23 + 6 * stretch.grip), 1.95, scar, 0.62, 3);
    if (i % 2 === 0) g.shard(root, ring(t + 0.14, 1.33, 17), 3.62, marrow, 0.8, 4);
  }
  passenger(g, m, m.p(0, 109, 5), 0);
  for (const s of sides) passenger(g, m, m.p(s * 52, 100, -5), s);
}

export function guardianHead(g: Sculpt, pose: Anatomy, form: BossForm) {
  const reach = (form === 'ravager' ? 11 : form === 'bulwark' ? 7 : 5) * (1 - 0.81 * pose.fall);
  // The lower jaw cannot hinge through the exposed core. Pivot around
  // the neck pin on a deep nod, keeping the spine and socket tracks intact.
  const chin = pose.skull(0, -20, reach + 29);
  const clearance = pose.mask === 3 && !pose.dead ? max(0, pose.core[1] + 13 - chin[1]) : 0;
  const angle = Math.min(0.53, clearance / 27);
  const c = cos(angle),
    d = sin(angle);
  const at = (x: number, y: number, z: number) => pose.skull(x, y * c + z * d, z * c - y * d + reach);
  const m = { ...pose, skull: at };
  g.rod(pose.head, at(0, 1, 2), 13, 12, iron, -1.2, 6);
  if (form === 'tyrant') mask(g, m);
  else if (form === 'amalgamation') throat(g, m);
  else skull(g, m, form === 'ravager');
}
