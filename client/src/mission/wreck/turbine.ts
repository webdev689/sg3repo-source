// The pump well occupies four by two deck tiles. The guard screens and travelling
// plates share their footprint with the solids shipped by the room.
import type { G, Point } from '../render/g.ts';
import { ring } from './hull.ts';
import { abyss, brass, plate } from './insignia.ts';
import { black, cold, copper, dark, edge, iron, roomLight, steel, warm, TAU } from './kit.ts';
import { skin } from './skins.ts';

const hub = 196.5;
const signal = '#f47546';
const ready = '#77dbb5';

function lining(g: G) {
  g.box(0, -5.05, hub, 10, 0.1, 5, black);
  for (const s of [-1, 1]) {
    const z = hub + s * 2.5;
    g.box(0, -2.5, z, 10, 5, 0.1, abyss);
    g.box(5 * s, -2.5, hub, 0.1, 5, 5, dark);
    for (let i = 0; i < 4; i++) {
      const x = -5 + i * 2.5;
      g.tile(
        skin('wall', i),
        [x, 0, z - s * 0.08],
        [x + 2.5, 0, z - s * 0.08],
        [x + 2.5, -4.6, z - s * 0.08],
        [x, -4.6, z - s * 0.08],
      );
      g.box(x + 0.12, -2.27, z - s * 0.13, 0.14, 4.54, 0.19, iron);
      g.box(x + 0.82, -0.24, z - s * 0.17, 1.14, 0.064, 0.15, warm);
    }
    // A narrow break in the armour lets the pilot see the pressure gauges below.
    for (const y of [0.08, 0.82, 2.32]) g.box(0, y, z, 10, 0.16, 0.16, y < 1 ? iron : brass);
    for (let j = -5; j <= 5; j++) {
      const x = j * 0.98;
      g.box(x, 1.18, z, 0.095, 2.36, 0.14, dark);
      if (j < 5) {
        g.box(x + 0.49, 0.45, z, 0.91, 0.63, 0.105, plate);
        g.box(x + 0.49, 0.54, z, 0.66, 0.046, 0.15, j % 3 ? edge : warm);
        // Laminated screen with a diagonal brace and ceramic impact marks.
        g.rod([x, 0.87, z], [x + 0.98, 2.27, z], 0.03, steel, 4);
        for (let k = 0; k < 4; k++) g.box(x + 0.13 + 0.21 * k, 1.38, z, 0.1, 0.031, 0.045, steel);
      }
    }
    for (const x of [-5, 5]) {
      g.box(x, 1.2, z, 0.16, 2.4, 0.18, iron);
      g.box(x, 2.14, z, 0.21, 0.21, 0.22, warm);
    }
    // A bank of split supply pipes feeds the bearing from above the player.
    for (let i = 0; i < 3; i++) {
      const x = s * (4.35 - i * 0.5);
      g.rod([x, 5.83, hub - 2.9], [x, 5.83, hub + 2.9], 0.21, i === 2 ? copper : iron, 8);
      g.rod([x, 5.83, z], [x, 8, z], 0.205, iron, 8);
      for (const h of [6.3, 6.62, 7.53]) g.rod([x, h, z], [x, h + 0.12, z], 0.26, dark, 8);
    }
  }
  // A matching drive overhead keeps the motion visible from the entry ramp.
  for (const y of [-1.48, 4.18]) {
    g.rod([0, y - 0.21, hub], [0, y + 0.21, hub], 0.56, plate, 12);
    ring(g, [0, y, hub], 2.36, 2.09, 32, 0, 32, [edge, iron, iron, brass]);
    ring(g, [0, y + 0.02, hub], 2.1, 2.04, 32, 0, 32, copper);
    for (let j = 0; j < 12; j++) {
      const a = (TAU * j) / 12;
      g.box(Math.cos(a) * 2.24, y, hub + Math.sin(a) * 2.24, 0.19, 0.22, 0.19, dark);
    }
  }
  g.rod([0, 4.21, hub], [0, 8, hub], 1.39, dark, 16);
  for (let k = 0; k < 6; k++)
    g.rod([0, 4.5 + 0.57 * k, hub], [0, 4.71 + 0.57 * k, hub], 1.62, k % 2 ? copper : iron, 16);
  for (let j = 0; j < 16; j++) {
    const a = (TAU * j) / 16;
    g.rod(
      [Math.cos(a) * 1.62, 4.38, hub + Math.sin(a) * 1.62],
      [Math.cos(a) * 2.27, 4.18, hub + Math.sin(a) * 2.27],
      0.081,
      iron,
      5,
    );
  }
}

function wheel(g: G, y: number, phase: number) {
  for (let j = 0; j < 12; j++) {
    const a = phase + (TAU * j) / 12;
    const p = (u: number, r: number, lift: number): Point => [Math.cos(a + u) * r, y + lift, hub + Math.sin(a + u) * r];
    g.quad(
      p(0, 0.42, 0),
      p(0.35, 2.04, 0.03),
      p(0.58, 2.04, -0.13),
      p(0.31, 0.42, -0.12),
      j % 3 === 0 ? copper : steel,
    );
    g.quad(p(0.35, 2.04, 0.03), p(0.58, 2.04, -0.13), p(0.58, 1.91, -0.13), p(0.35, 1.91, 0.03), brass);
  }
}

export function turbine(g: G, t: number, travel: number, steady: boolean) {
  if (Math.abs(g.cam.z - hub) > 30) return;
  g.cache('dr-turbine', () => lining(g));
  const open = travel >= 1;
  const lit = travel > 0;
  const colour = open ? ready : lit ? warm : signal;
  const phase = steady ? 0 : t * 0.23 + travel * travel * (3 - 2 * travel) * 1.4;
  wheel(g, 4.18, phase);
  wheel(g, -1.48, -phase);
  const eased = travel * travel * (3 - 2 * travel);
  for (const s of [-1, 1]) {
    const x = s * 5;
    const lip = x * (1 - eased);
    // Each deck grows from its own side, then locks flush at x=0.
    if (travel > 0) {
      g.box((x + lip) * 0.5, -0.12, hub, 5 * eased, 0.24, 4.88, dark);
      for (let i = 0; i < 8; i++) {
        const w = (5 * eased) / 8;
        g.box(lip + s * w * (i + 0.5), 0.002, hub, w * 0.95, 0.012, 4.72, i % 2 ? iron : plate);
        for (const side of [-1, 1])
          g.box(lip + s * w * (i + 0.5), 0.013, hub + side * 1.65, w * 0.8, 0.012, 0.11, i === 0 ? cold : brass);
      }
    }
    if (!open) {
      const h = 2.38 * (1 - Math.max(0, (travel - 0.8) * 5));
      // The interlock blocks fire until the deck seats. A solid shutter
      // under the luminous strips makes that protection legible.
      for (const side of [-1, 1]) {
        const v = hub + side * 1.15;
        g.box(x, h / 2, v, 0.072, h, 2.28, plate);
        for (const face of [-1, 1]) {
          g.box(x + face * 0.047, h * 0.5, v, 0.027, h * 0.48, 1.97, dark);
          for (let j = -2; j <= 2; j++)
            g.box(x + face * 0.065, h * 0.49, v + j * 0.32, 0.014, h * 0.39, 0.115, brass, 0, 0.26 * h);
        }
      }
      for (const dz of [-2.3, 0, 2.3]) g.box(x, h * 0.5, hub + dz, 0.12, h, 0.12, dark);
      for (const k of [0.18, 0.39, 0.6, 0.81, 1]) g.box(x, k * h, hub, 0.155, 0.038, 4.7, colour);
    }
    for (const side of [-1, 1]) {
      const z = hub + side * 2.37;
      if (open)
        for (let j = 0; j < 5; j++) {
          g.box(s * (j + 0.5), 0.014, z - side * 0.28, 0.62, 0.017, 0.064, ready);
          g.box(s * (j + 0.5), 0.072, z, 0.94, 0.14, 0.1, iron);
        }
      g.box(x, 1.12, z, 0.17, 0.72, 0.17, colour);
      g.glow(x, 1.13, z, 1.42, colour, 0.33);
      g.box(lip, -0.05, z, 0.07, 0.1, 0.16, warm);
    }
    for (let j = 0; j < 6; j++)
      g.box(s * (0.35 + 0.64 * j), 1.02, hub + 2.5, 0.47, 0.052, 0.085, travel > j / 6 ? ready : signal);
  }
  // The frame has one point light, so of a light on each side only the east one ever showed.
  roomLight(g, 3.6, 2.6, hub, lit ? cold : warm, 0.55, 6);
}
