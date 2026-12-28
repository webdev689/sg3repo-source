// The old gallery overlooks a flooded working. Its far bank and the track above the water
// stay attached to the rock. Only the broken path of a lamp on the water follows the eye.
import type { Point } from '../render/g.ts';
import { black, iron, steel, wire } from '../wreck/kit.ts';
import { brass } from '../wreck/insignia.ts';
import type { ExpeditionPlan } from './expeditionPlan.ts';
import { random } from './land.ts';
import { stone } from './shiftCave.ts';
import { amber, canvas, pair, type Kit } from './shiftKit.ts';

export const reach = 12.8;
const water = -1.84;
const tints = [
  ['#101927', '#2d4855', '#824736', '#ffb468'],
  ['#092739', '#226a86', '#4597b1', '#c4f8ff'],
  ['#0c2324', '#215357', '#3f745c', '#deff98'],
  ['#102630', '#245165', '#355868', '#8bbaca'],
] as const;
export function brine(variant: number) {
  const [low, lit, high, flash] = tints[variant]!;
  return canvas('brine/' + variant, 512, 384, (b) => {
    const r = random(0x8102 + variant);
    const shade = b.createLinearGradient(0, 0, 0, 384);
    shade.addColorStop(0, low);
    shade.addColorStop(0.28, high);
    shade.addColorStop(0.51, lit);
    shade.addColorStop(0.93, low);
    b.fillStyle = shade;
    b.fillRect(0, 0, 512, 384);
    // The texture runs from the far bank to the undercut of the bridge.
    for (let i = 0; i < 3400; i++) {
      const y = Math.floor(r() * 384),
        u = Math.floor(r() * 518) - 6;
      const bright = Math.sin(u * 0.082 + y * 0.03) + Math.sin(y * 0.087 - u * 0.02) + r();
      b.fillStyle = bright > 1.34 ? flash + '4A' : bright < -0.2 ? low + '88' : lit + '68';
      b.fillRect(u, y, 1 + Math.floor(r() * r() * 25), 1 + Math.floor(r() * 2));
      if (i % 8 === 0) b.fillRect(u + 3, y + 3, 2 + Math.floor(r() * 12), 1);
    }
  });
}

const lights = (s: number, half: number) =>
  [s * half * (s > 0 ? 0.43 : 0.61), s > 0 ? 0.85 : 1.73, s > 0 ? -7.7 : -9.21] as const;
export function lake({ p, mat, g, block, bar }: Kit, plan: ExpeditionPlan, half: number, id: number) {
  const { variant } = plan;
  const r = random(0x7ab41 ^ plan.seed ^ id);
  const { faces, vein, lip } = stone(variant);
  const lamp = tints[variant]![3];
  mat(brine(variant), 0, water, -reach / 2 + 0.12, half * 2, reach + 0.28);
  const cut = (x: number, y: number, z: number, length: number, w: number) => {
    const tip = p(x + (r() - 0.5) * w, y + length, z + 0.4);
    const a = p(x - w, y, z),
      b = p(x + w, y, z),
      c = p(x + 0.19 * w, y, z + w);
    g.tri(a, b, tip, faces[1]);
    g.tri(a, tip, c, faces[3]);
    g.tri(c, tip, b, faces[2]);
    if (variant !== 2) g.rod(c, tip, 0.031, vein);
  };
  for (const s of pair) {
    const [x, y, z] = lights(s, half);
    // The signal on the old pipe track remains above the flood line.
    bar([x - 0.24, water - 0.2, z], [x - 0.24, y + 0.38, z], 0.074, steel, 6);
    bar([x - 0.24, y + 0.24, z], [x + 0.49, y + 0.24, z], 0.069, brass, 5);
    block(x, y, z, 0.64, 0.39, 0.23, black);
    block(x, y, z + 0.151, 0.49, 0.23, 0.09, lamp);
    block(x - 0.24, water + 0.14, z, 0.46, 0.26, 0.48, iron);
    for (let i = 0; i < 7; i++) {
      const u = s * (half - 0.93 - r() * 0.31),
        v = -2.51 - i * 1.31;
      cut(u, water - 0.36, v, 0.66 + r() * 1.31, 0.52 + r() * 0.34);
    }
    for (let i = 0; i < 6; i++) {
      const u = s * (0.55 + (i * (half - 1.34)) / 6);
      const length = variant === 1 ? 3.88 : 2.17;
      cut(u, 9.34, -11 + r(), -length - r() * 3.9, 0.59 + r() * 0.53);
      cut(u, water - 0.46, -11.94, 1.18 + r() * 0.8, 0.91);
    }
  }
  for (let i = 0; i < 3; i++) {
    const y = water + 0.32 + i * 0.25;
    bar([-half, y, -10.4], [half, y, -10.4], 0.079, i === 2 ? lip : iron);
  }
  for (let j = 0; j < 4; j++) {
    const x = half * (j * 0.42 - 0.63);
    const z = -9.01 - r() * 1.46;
    if (variant === 0) {
      cut(x, water - 0.38, z, 1.91 + r(), 0.62);
      bar([x, water + 0.25, z + 0.43], [x + 0.23, water + 1.39, z + 0.31], 0.044, lip);
    } else if (variant === 1) {
      for (let i = 0; i < 3; i++) cut(x + 0.23 * i, water - 0.2, z + 0.44 * i, 1.12 + r() * 1.82, 0.241);
    } else {
      // A cable of roots parts just above the water before it disappears.
      const a = p(x, 9.29, z),
        b = p(x + 0.62, 5.51, z + 1.1),
        c = p(x, 1.14, z + 0.67);
      wire(g, [a, b, c], 0.14, faces[3]);
      for (const s of pair) {
        const e = p(x + s * 0.62, water - 0.19, z + 1.27);
        wire(g, [c, p(x + s * 0.49, 0.17, z + 0.13), e], 0.089, faces[1]);
        block(x + s * 0.37, 0.44, z + 0.29, 0.14, 0.39, 0.14, lip);
      }
    }
  }
}

// Mirror each work lamp across the horizontal plane. The segment between the
// virtual source and the eye supplies the centre, even through a zoomed sight.
export function reflection({ p, g }: Kit, plan: ExpeditionPlan, half: number, t: number, car?: number) {
  const [low, lit, high, flash] = tints[plan.variant]!;
  const centre = p(0, water, 0);
  const { x, y, z } = g.cam;
  if (y <= centre[1] || Math.hypot(x - centre[0], z - centre[2]) > 26) return;
  const local = (a: Point) => (x - centre[0]) * (a[0] - centre[0]) + (z - centre[2]) * (a[2] - centre[2]);
  const eye = local(p(1, water, 0)),
    front = local(p(0, water, 1));
  const wave = (u: number, v: number, w: number, d: number, c: string) => {
    if (Math.abs(u) + w >= half - 0.11 || v > -0.26 || v < -reach + 0.24) return;
    const y = water + 0.014;
    g.quad(p(u - w, y, v), p(u + w, y, v + 0.017), p(u + w * 0.7, y, v + d), p(u - w * 0.63, y, v + d - 0.02), c);
  };
  // The hoist casts a dark break through the brighter ripples. Its paired
  // marker lamps sit on the front face, slightly closer than the undercarriage.
  if (car !== undefined) {
    const mirror = (h: number) => (y - centre[1]) / (y - centre[1] + h - water);
    const hull = mirror(2.61);
    const signal = mirror(2.94);
    for (let i = -6; i <= 6; i++) {
      const ripple = Math.sin(i * 13.41 + t * 1.92);
      wave(
        eye + (car - eye) * hull + 0.06 * ripple,
        front + (-4.67 - front) * hull + i * 0.061,
        (0.87 + 0.13 * ripple) * hull,
        0.049,
        low,
      );
      for (const side of pair) {
        const u = eye + (car + 0.67 * side - eye) * signal;
        const v = front + (-4.09 - front) * signal;
        wave(u + 0.052 * ripple, v + i * 0.083, 0.095 + 0.037 * ripple, 0.032, i % 3 ? amber : high);
      }
    }
  }
  for (const s of pair) {
    const [u, h, v] = lights(s, half);
    const m = (y - centre[1]) / (y - centre[1] + h - water);
    const a = eye + (u - eye) * m,
      b = front + (v - front) * m;
    for (let i = -14; i <= 14; i++) {
      const phase = i * 8.43 + t * 1.73 + s;
      const x = a + 0.13 * Math.sin(phase * 0.83);
      const z = b + 0.111 * i + 0.036 * Math.cos(phase);
      const w = (1.25 - Math.abs(i) / 14) * (0.19 + 0.1 * Math.cos(phase * 0.63));
      wave(x, z, w, 0.054, i % 3 ? flash : high);
      if (i % 4 === 0) wave(x + 0.21, z + 0.069, w * 0.76, 0.036, lit);
    }
    // Short arcs around each submerged stanchion. Their centres never slide.
    for (let i = 0; i < 9; i++) {
      const a = (t * 0.27 + i * 0.324) % 1;
      const span = 0.25 + a * 0.52;
      wave(u - 0.24 + span * Math.sin(i * 2.39), v + span * Math.cos(i * 2.39), 0.11, 0.056, i % 2 ? low : high);
    }
  }
}
