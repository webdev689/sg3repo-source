// At deck level, in the lot's own coordinates. Every piece of cover is drawn from its actual solid.
// The fine details have their own seed, so streaming a room never changes the weathering on its facade.
import type { Colour, Point } from '../render/g.ts';
import type { Solid } from './breakable.ts';
import { vehicle } from './cityStreets.ts';
import { colony, sides, type Colony } from './colony.ts';
import type { Fitting, Room } from './interiors.ts';
import { random } from './land.ts';
import { woven, bone, coal, frame, glazed, lamp, orange, rust, shining, steel, trim, yellow } from './siteKit.ts';

const ink = 0x222e31,
  canvas = 0x70695b,
  leather = 0x634838,
  copper = 0xad6346;
const screen = shining(0x74c6b5);
const cloth = [0x335054, 0x604248, 0x56614e, 0x60564c, 0x2e465d];
const cases = [0x725d42, 0x524c3b, 0x927856, 0x495753];
const paper = 0xc0b9a1;

/** Printed forms, punched tray and a metal cup with a dark rim. */
function shift(c: Colony, x: number, y: number, z: number, angle: number) {
  const { box, bar } = c;
  box(x, y + 0.018, z, 0.37, 0.036, 0.47, frame);
  box(x, y + 0.047, z, 0.32, 0.024, 0.4, paper, angle);
  for (let i = 0; i < 4; i++)
    box(
      x - 0.018,
      y + 0.061,
      z + 0.055 * i - 0.11,
      i === 0 ? 0.22 : 0.14,
      0.004,
      i === 0 ? 0.028 : 0.012,
      i === 0 ? rust : steel,
      angle,
    );
  box(x + 0.07, y + 0.071, z + 0.02, 0.022, 0.021, 0.24, yellow, 0.4);
  const u = x + 0.332;
  bar([u, y, z], [u, y + 0.155, z], 0.079, bone, 7);
  bar([u, y + 0.154, z], [u, y + 0.16, z], 0.067, coal, 7);
  box(u + 0.088, y + 0.084, z, 0.064, 0.069, 0.035, bone);
}

function terminal(c: Colony, x: number, base: number, z: number, lit: boolean) {
  const { box } = c;
  box(x, base + 0.032, z, 0.41, 0.064, 0.29, steel);
  box(x, base + 0.14, z, 0.108, 0.24, 0.12, frame);
  box(x, base + 0.385, z, 0.82, 0.47, 0.13, coal);
  box(x, base + 0.39, z + 0.069, 0.74, 0.377, 0.024, glazed(0x193a3c));
  if (lit) {
    box(x, base + 0.537, z + 0.085, 0.68, 0.03, 0.009, screen);
    for (let j = 0; j < 6; j++) {
      const u = x + j * 0.056 - 0.022,
        high = 0.041 + 0.043 * ((j * 3 + 1) % 5);
      box(u, base + 0.246 + high / 2, z + 0.085, 0.04, high, 0.009, j === 4 ? orange : screen);
      if (j % 2) box(x - 0.185, base + 0.458 - j * 0.039, z + 0.085, 0.25 - j * 0.01, 0.019, 0.01, trim);
    }
  }
  box(x, base + 0.035, z + 0.34, 0.583, 0.066, 0.22, coal, 0.032);
  for (let i = 0; i < 3; i++) box(x, base + 0.071, z + 0.283 + i * 0.053, 0.49, 0.012, 0.031, steel, 0.032);
}

function carton(c: Colony, x: number, y: number, z: number, w: number, h: number, d: number, col: Colour) {
  const { box } = c;
  box(x, y + h / 2, z, w, h, d, col);
  box(x, y + h / 2, z, 0.11, h + 0.006, d + 0.012, woven(canvas));
  box(x - w * 0.26, y + h * 0.59, z + d / 2, Math.min(0.26, w * 0.34), h * 0.39, 0.018, paper);
  box(x - w * 0.26, y + h * 0.61, z + d / 2 + 0.011, Math.min(0.18, w * 0.21), 0.025, 0.009, ink);
}

// Local +z faces the soldier. Turn the panel, its lock and its markings around
// the same pin, including on sites mirrored by siteFrame.
function hinged(c: Colony, axis: number, face: number, angle: number) {
  if (!angle) return c;
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  const point = (x: number, y: number, z: number): Point => [
    axis + cos * (x - axis) - sin * (z - face),
    y,
    face + sin * (x - axis) + cos * (z - face),
  ];
  const box: Colony['box'] = (x, y, z, w, h, d, ink, spin = 0, pitch, roll) =>
    c.box(...point(x, y, z), w, h, d, ink, spin + angle, pitch, roll);
  const bar: Colony['bar'] = (a, b, r, ink, count) => c.bar(point(...a), point(...b), r, ink, count);
  return { box, bar };
}

// The metal case has a real recess. Leave room for the door and wheel in
// front of the shelves, and for the search lamp on the stationary header.
function casing(c: Colony, x: number, h: number, z: number, w: number, d: number, vault: boolean) {
  const ink = vault ? coal : frame;
  const back = z - (d - 0.06) / 2;
  c.box(x, h / 2, back, w, h, 0.06, ink);
  const inside = w - 0.16;
  for (const s of sides) c.box(x + (s * (w - 0.08)) / 2, h / 2, z + 0.03, 0.08, h, d - 0.06, ink);
  c.box(x, h - 0.09, z + 0.03, inside, 0.18, d - 0.06, ink);
  c.box(x, 0.045, z + 0.03, inside, 0.09, d - 0.06, ink);
  c.box(x, h / 2, back + 0.031, inside, h - 0.18, 0.003, 0x10171b);
  for (const at of vault ? [0.441] : [h / 3, (h * 2) / 3]) {
    c.box(x, at, z - 0.035, inside, 0.038, d - 0.19, steel);
    c.box(x, at, z + d / 2 - 0.126, inside, 0.045, 0.012, trim);
  }
}

// Ordinary buildings draw the full fixture once. Expedition rooms cache its
// body and move the original doors and drawers with the owner's search.
export function furnishing(
  c: Colony,
  type: Fitting,
  [x, z, w, d, , h]: Solid,
  room: Room,
  floor = 0,
  lit = true,
  part?: 'frame' | { open: number; empty: boolean },
) {
  const body = typeof part !== 'object';
  const travel = body ? 0 : part.open;
  const { box, bar, paint, accent } = c;
  const face = z + d / 2,
    back = z - d / 2,
    top = h - 0.12;
  const roll = random(room.seed ^ Math.imul(floor + 7, 0x2768be9d) ^ Math.floor(x * 100 + z * 17));
  const fabric = cloth[Math.floor(roll() * cloth.length)]!;
  const live = lit && roll() < 0.73;
  // A contact shadow and plinth stop hardware floating on polished flooring.
  if (body) box(x, 0.008, z, w + 0.08, 0.016, d + 0.075, 0x272e30);
  switch (type) {
    case 'partition': {
      const half = w / 2;
      box(x, h / 2, z, w - 0.02, h - 0.02, d, paint);
      for (const s of sides) {
        const v = z + s * (d / 2 + 0.021);
        box(x, 1.69, v, w - 0.21, 1.02, 0.044, glazed(0x30454d));
        box(x, 0.42, v, w, 0.095, 0.055, accent);
        box(x, 1.14, v, w, 0.086, 0.13, steel);
        box(x, 0.13, v, w, 0.22, 0.05, frame);
        box(x + s * (half - 0.052), h / 2, z, 0.104, h, d + 0.098, frame);
        for (const side of sides) {
          box(x + side * w * 0.177, 1.69, v, 0.064, 1.08, 0.086, steel);
          box(x + side * w * 0.341, 1.75, v + s * 0.023, w * 0.22, 0.09, 0.018, bone);
        }
        // Pinned service bulletin and a folded corner.
        const u = x + w * 0.12;
        box(u, 0.81, v, 0.37, 0.51, 0.085, paper, 0, 0, -0.06 * s);
        box(u, 0.954, v + s * 0.044, 0.26, 0.082, 0.009, rust);
        for (let j = 0; j < 3; j++) box(u, 0.833 - j * 0.066, v + s * 0.044, 0.19 + j * 0.02, 0.025, 0.009, ink);
      }
      return;
    }
    case 'bunk': {
      for (const s of sides)
        for (const end of sides) box(x + s * (w / 2 - 0.05), h / 2, z + end * (d / 2 - 0.06), 0.09, h, 0.09, steel);
      for (const y of [0.38, 1.35]) {
        box(x, y, z, w, 0.13, d, frame);
        box(x, y + 0.13, z, w - 0.16, 0.14, d - 0.17, 0x7b8377);
        box(x, y + 0.24, back + 0.5, w - 0.29, 0.11, 0.54, bone, roll() * 0.22 - 0.11);
        // A blanket folded at the foot occupies less of the mattress and sits two layers high.
        const folded = roll() < 0.42;
        const depth = d * (folded ? 0.24 : 0.49);
        const at = face - 0.25 - depth / 2;
        const thick = folded ? 0.16 : 0.08;
        box(x, y + 0.17 + thick / 2, at, w - 0.14, thick, depth, woven(fabric));
        box(x, y + 0.17 + thick, at - depth / 2 + 0.06, w - 0.14, 0.052, 0.18, woven(canvas));
        for (const side of sides) box(x + side * (w / 2 - 0.14), y + 0.17 + thick, at, 0.038, 0.011, depth - 0.1, trim);
      }
      for (const s of sides) {
        box(x + s * w * 0.194, 0.82, face - 0.04, 0.045, 1.56, 0.068, trim);
        box(x + s * (w / 2 - 0.055), 1.733, z, 0.065, 0.082, d, steel);
      }
      for (let j = 0; j < 5; j++) box(x, 0.18 + j * 0.31, face - 0.024, w * 0.39, 0.052, 0.05, steel);
      carton(c, x, 0.02, z + d * 0.21, w * 0.69, 0.267, d * 0.42, leather);
      return;
    }
    case 'sofa': {
      const seats = w > 2.42 ? 3 : 2,
        wide = (w - 0.28) / seats;
      box(x, 0.215, z, w - 0.15, 0.35, d - 0.14, leather);
      for (const s of sides) {
        box(x + s * (w / 2 - 0.095), 0.38, z, 0.19, 0.61, d, woven(fabric));
        box(x + s * (w / 2 - 0.095), 0.71, z, 0.2, 0.07, d, woven(canvas));
      }
      for (let j = 0; j < seats; j++) {
        const u = x + (j - (seats - 1) / 2) * wide;
        box(u, 0.466, z + 0.085, wide - 0.047, 0.21, d - 0.28, woven(fabric));
        box(u, 0.623, back + 0.169, wide - 0.04, 0.69, 0.275, woven(fabric), 0, -0.092);
        for (const s of sides) box(u + s * wide * 0.24, 0.76, back + 0.291, 0.041, 0.041, 0.056, leather);
        box(u, 0.48, face - 0.053, wide - 0.09, 0.026, 0.013, woven(canvas));
      }
      const end = roll() < 0.5 ? -1 : 1;
      const book = x + end * w * 0.234;
      const angle = roll() * 0.48 - 0.24;
      box(x - end * w * 0.22, 0.69, z - 0.06, w * 0.34, 0.18, 0.54, c.accent, end * 0.11, -0.29);
      box(book, 0.599, z + 0.11, w * 0.27, 0.068, 0.36, leather, angle);
      box(book, 0.64, z + 0.11, w * 0.23, 0.022, 0.33, paper, angle);
      return;
    }
    case 'car': {
      vehicle(
        colony({ ...c, rnd: roll }, c.terrain),
        { x, z, yaw: roll() < 0.5 ? 0 : Math.PI, kind: 'car', paint: fabric, wreck: false },
        0,
      );
      for (const s of sides) box(x, 0.013, z + s * (d / 2 + 0.29), w + 0.36, 0.022, 0.092, bone);
      box(x + w / 2 + 0.18, 0.025, z, 0.19, 0.052, d, steel);
      return;
    }
    case 'station': {
      const y = h - 0.66;
      const desk = d > 1.53 ? d * 0.62 : d;
      box(x, y - 0.055, back + desk / 2, w, 0.11, desk, 0x705d4e);
      box(x, y - 0.129, back + desk - 0.02, w, 0.04, 0.046, accent);
      for (const side of sides) {
        const u = x + side * w * 0.37;
        box(u, y / 2, back + desk / 2, w * 0.21, y - 0.1, desk * 0.86, steel);
        for (let j = 0; j < 3; j++) {
          const v = 0.15 + j * 0.212;
          box(u, v, back + desk * 0.94, w * 0.186, 0.18, 0.06, frame);
          box(u, v + 0.027, back + desk * 0.977, w * 0.12, 0.034, 0.068, trim);
        }
      }
      terminal(c, x, y, back + desk * 0.36, live);
      if (w > 2.19) shift(c, x + w * 0.28, y, back + desk * 0.59, -0.08);
      if (w > 2.76) terminal(c, x - w * 0.32, y, back + desk * 0.35, lit && !live);
      if (d > 1.53) {
        const v = face - 0.39;
        for (const sign of sides) box(x, 0.1, v, 0.68, 0.065, 0.075, frame, sign * 0.76);
        bar([x, 0.11, v], [x, 0.44, v], 0.066, steel, 6);
        box(x, 0.49, v, 0.66, 0.15, 0.61, woven(fabric));
        box(x, 0.814, face - 0.115, 0.63, 0.58, 0.124, woven(fabric), 0, 0.1);
        box(x, 0.84, face - 0.03, 0.32, 0.13, 0.065, steel);
      }
      return;
    }
    case 'shelves': {
      for (const s of sides) {
        box(x + s * (w / 2 - 0.05), h / 2, z, 0.1, h, d, frame);
        box(x + s * (w / 2 - 0.051), h / 2, face, 0.092, h, 0.047, accent);
      }
      box(x, h / 2, back, w - 0.02, h - 0.02, 0.065, steel);
      for (let j = 0; j < 4; j++) {
        const y = 0.16 + j * 0.602;
        box(x, y, z, w - 0.02, 0.083, d - 0.02, steel);
        box(x, y, face, w, 0.06, 0.056, trim);
        if (j === 3) continue;
        const count = w > 2.6 ? 3 : 2,
          wide = (w - 0.28) / count;
        for (let k = 0; k < count; k++) {
          const u = x + (k - (count - 1) / 2) * wide;
          if (roll() < 0.095) continue;
          if (room.use === 'market' && j === 1) {
            for (const s of [-1, 0, 1]) {
              const p = u + s * wide * 0.29,
                col = s === 1 ? orange : paint;
              bar([p, y + 0.04, face - 0.23], [p, y + 0.38, face - 0.23], Math.min(0.091, wide * 0.119), col, 5);
              box(p, y + 0.42, face - 0.23, 0.085, 0.087, 0.085, bone);
            }
          } else
            carton(c, u, y + 0.044, z, wide - 0.04, 0.31 + roll() * 0.18, d - 0.21, cases[Math.floor(roll() * 4)]!);
        }
      }
      return;
    }
    case 'pallet': {
      for (const s of [-1, 0, 1]) box(x + s * w * 0.39, 0.087, z, 0.146, 0.17, d, leather);
      for (let j = 0; j < 6; j++) box(x, 0.192, back + (d * (j + 0.5)) / 6, w, 0.055, d / 7, woven(canvas));
      const rows = w > 2.8 ? 3 : 2;
      for (let l = 0; l < 2; l++)
        for (let j = 0; j < rows; j++) {
          const width = (w - 0.096) / rows,
            u = x + (j - (rows - 1) / 2) * width;
          carton(c, u, 0.231 + l * 0.695, z, width - 0.055, 0.671, d - 0.128, l === 0 ? cases[j]! : paint);
        }
      for (const s of sides) box(x + s * w * 0.26, h / 2 + 0.061, z, 0.082, h - 0.114, d - 0.053, yellow);
      return;
    }
    case 'pump': {
      box(x, 0.167, z, w, 0.33, d, frame);
      box(x, 0.52, z, w - 0.094, 0.51, d - 0.08, paint);
      for (let n = 0; n < 6; n++) box(x - w * 0.18, 0.37 + n * 0.058, face - 0.023, w * 0.39, 0.03, 0.049, coal);
      const radius = Math.min(0.44, d * 0.361);
      bar([x - w * 0.46, 1.23, z], [x + w * 0.45, 1.23, z], radius, steel, 9);
      for (const s of sides) {
        const u = x + s * w * 0.377;
        bar([u - 0.062, 1.23, z], [u + 0.062, 1.23, z], radius + 0.052, accent, 9);
        box(u, 0.934, z, w * 0.13, 0.48, d * 0.61, frame);
        bar([u, 1.54, z], [u, 1.76, z], 0.069, copper, 6);
      }
      bar([x - w * 0.38, 1.76, z], [x + w * 0.38, 1.76, z], 0.068, copper, 6);
      for (let j = 0; j < 5; j++) {
        const u = x + w * (j - 2) * 0.099;
        bar([u - 0.018, 1.23, z], [u + 0.018, 1.23, z], radius + 0.033, frame, 8);
      }
      const u = x + w * 0.236;
      bar([u, 0.541, face - 0.075], [u, 0.541, face + 0.03], 0.147, ink, 8);
      bar([u, 0.541, face + 0.03], [u, 0.541, face + 0.051], 0.119, bone, 8);
      box(u, 0.549, face + 0.059, 0.023, 0.181, 0.019, rust, 0, 0, 0.62);
      return;
    }
    case 'switchboard': {
      const count = w < 2.27 ? 2 : 3;
      box(x, h / 2, z, w, h, d - 0.096, frame);
      for (let k = 0; k < count; k++) {
        const wide = w / count,
          u = x + (k - (count - 1) / 2) * wide;
        box(u, h / 2, face - 0.055, wide - 0.065, h - 0.13, 0.12, steel);
        box(u, 1.49, face + 0.01, wide - 0.16, 0.567, 0.065, coal);
        box(u, 1.58, face + 0.049, wide - 0.23, 0.26, 0.018, glazed(0x253940));
        for (let n = 0; n < 4; n++) {
          box(u + (n - 1.5) * wide * 0.122, 1.323, face + 0.057, 0.042, 0.056, 0.036, live && n !== k ? screen : rust);
          box(u, 0.24 + n * 0.096, face + 0.017, wide - 0.216, 0.046, 0.031, coal);
        }
        box(u, 0.974, face + 0.027, wide * 0.38, 0.105, 0.046, yellow);
        box(u, 0.974, face + 0.055, 0.044, 0.074, 0.019, ink, 0, 0, 0.31);
        box(u, 1.88, face + 0.016, wide * 0.24, 0.087, 0.023, trim);
      }
      for (const s of sides) {
        const u = x + s * (w / 2 - 0.13);
        bar([u, 0.11, back + 0.034], [u, h - 0.16, back + 0.034], 0.069, copper, 5);
        for (const y of [0.34, 1.74]) box(u, y, back + 0.015, 0.23, 0.068, 0.122, steel);
      }
      return;
    }
    case 'kitchen':
    case 'counter': {
      const kitchen = type === 'kitchen',
        units = w > 2.12 ? 3 : 2;
      const y = h - 0.22;
      box(x, y / 2, z, w - 0.115, y, d - 0.154, kitchen ? 0x59463c : paint);
      box(x, y, z, w, 0.093, d, kitchen ? bone : steel);
      box(x, y - 0.115, face - 0.048, w - 0.072, 0.063, 0.067, kitchen ? steel : accent);
      for (let k = 0; k < units; k++) {
        const u = x + (k - (units - 1) / 2) * ((w - 0.17) / units);
        box(u, 0.42, face - 0.07, (w - 0.21) / units - 0.02, 0.62, 0.061, kitchen ? canvas : frame);
        box(u, 0.646, face - 0.033, w * 0.135, 0.041, 0.044, trim);
      }
      if (kitchen) {
        // Stamped steel basin, tap, hot plates and a saucepan left on the wrong ring.
        const u = x - w * 0.228,
          v = z - 0.064;
        box(u, y + 0.052, v, w * 0.398, 0.036, d * 0.63, trim);
        box(u, y + 0.073, v, w * 0.344, 0.019, d * 0.53, steel);
        box(u, y + 0.086, v, w * 0.29, 0.011, d * 0.49, ink);
        const tap = back + d * 0.134;
        bar([u, y + 0.053, tap], [u, y + 0.294, tap], 0.034, trim, 5);
        bar([u, y + 0.294, tap], [u, y + 0.294, tap + 0.22], 0.034, trim, 5);
        box(x + w * 0.212, y + 0.056, z, w * 0.394, 0.027, d * 0.655, ink);
        for (const s of sides) {
          const place = x + w * (0.212 + s * 0.094);
          bar([place, y + 0.074, z], [place, y + 0.094, z], Math.min(w * 0.084, 0.18), frame, 7);
        }
        const pan = x + w * 0.306;
        bar([pan, y + 0.092, z], [pan, y + 0.214, z], Math.min(0.169, w * 0.094), steel, 8);
        bar([pan, y + 0.214, z], [pan, y + 0.22, z], Math.min(0.136, w * 0.074), ink, 8);
        box(pan, y + 0.171, z + 0.202, 0.073, 0.047, 0.33, frame);
      } else {
        // Countertop scale, keypad, receipt and returnable bottles packed in two rows.
        const u = x - w * 0.245;
        box(u, y + 0.096, z, w * 0.376, 0.126, d * 0.515, frame);
        box(u, y + 0.171, z - 0.031, w * 0.304, 0.047, d * 0.356, trim);
        for (let j = 0; j < 5; j++)
          box(u + (j - 2) * w * 0.051, y + 0.165, z + d * 0.212, w * 0.04, 0.027, 0.063, j === 4 ? orange : bone);
        box(u, y + 0.154, z + d * 0.334, w * 0.125, 0.016, d * 0.154, paper, 0, -0.156);
        for (const side of sides)
          for (let n = 0; n < 3; n++) {
            const p = x + w * (0.142 + n * 0.091),
              v = z + side * 0.115;
            const r = Math.min(0.071, w * 0.041);
            bar([p, y + 0.052, v], [p, y + 0.224, v], r, n === 1 ? copper : glazed(0x345954), 6);
            bar([p, y + 0.224, v], [p, y + 0.289, v], r * 0.52, bone, 5);
          }
      }
      return;
    }
    case 'desk': {
      if (!body) {
        const slide = travel * 0.48;
        if (slide > 0) {
          box(x + 0.46, 0.675, face + slide / 2, 0.67, 0.024, slide, coal);
          for (const side of sides) box(x + 0.46 + side * 0.32, 0.75, face + slide / 2, 0.028, 0.15, slide, frame);
          if (!part.empty) box(x + 0.41, 0.707, face + slide * 0.55, 0.326, 0.04, slide * 0.6, paper, 0.02);
        }
        box(x + 0.46, 0.77, face + slide, 0.71, 0.22, 0.12, steel);
        box(x + 0.46, 0.78, face + 0.09 + slide, 0.25, 0.05, 0.07, bone);
        return;
      }
      box(x, h / 2, z, w - 0.19, h, d - 0.12, 0x665946);
      box(x, h, z, w, 0.1, d, trim);
      box(x - 0.38, h + 0.23, z - 0.13, 0.68, 0.45, 0.13, coal);
      box(x - 0.38, h + 0.22, z - 0.055, 0.56, 0.31, 0.03, glazed(0x315757));
      for (let i = 0; i < 3; i++) {
        if (part === 'frame' && i === 2) continue;
        box(x + 0.46, 0.27 + i * 0.25, face, 0.71, 0.22, 0.12, steel);
        box(x + 0.46, 0.28 + i * 0.25, face + 0.09, 0.25, 0.05, 0.07, bone);
        if (live) box(x - 0.448, h + 0.298 - i * 0.067, z - 0.034, 0.33 - i * 0.064, 0.022, 0.009, screen);
      }
      box(x - 0.358, h + 0.074, z + 0.201, 0.593, 0.049, 0.186, frame, 0.063);
      box(x - 0.504, 0.49, face - 0.044, 0.695, 0.78, 0.042, ink);
      for (const s of sides) box(x - 0.504 + s * 0.29, 0.46, face - 0.018, 0.042, 0.87, 0.112, steel);
      shift(c, x + 0.319, h + 0.053, z + 0.01, 0.115);
      return;
    }
    case 'safe': {
      if (body) {
        if (part === 'frame') casing(c, x, h, z, w, d, true);
        else c.box(x, h / 2, z, w, h, d, coal);
        for (const sign of sides) {
          c.bar(
            [x - 0.474, 0.486 + sign * 0.259, face + 0.056],
            [x - 0.474, 0.676 + sign * 0.259, face + 0.056],
            0.056,
            trim,
            6,
          );
          c.box(x + sign * 0.48, top + 0.017, z, 0.078, 0.25, d + 0.054, frame);
        }
        if (part === 'frame') return;
      } else if (!part.empty) {
        c.box(x + 0.07, 0.556, z, 0.37, 0.19, 0.414, leather);
        c.box(x + 0.07, 0.556, z, 0.105, 0.192, 0.426, bone);
      }
      const door = hinged(c, x - 0.474, face, Math.max(0, travel - 0.2) * 1.58);

      door.box(x, h / 2 - (part ? 0.035 : 0), face, w - 0.2, h - (part ? 0.3 : 0.23), 0.12, steel);
      door.bar([x, h / 2, face], [x, h / 2, face + 0.15], 0.21, frame, 8);
      for (const a of [-0.64, 0.64])
        door.box(x, h / 2, face + 0.17, 0.56, 0.07, 0.06, trim, 0, 0, a + Math.min(1, travel * 5) * 0.73);
      door.bar([x, h / 2, face + 0.152], [x, h / 2, face + 0.231], 0.068, leather, 7);
      const u = x + 0.349;
      door.box(u, 0.527, face + 0.064, 0.161, 0.321, 0.047, ink);
      for (let j = 0; j < 4; j++)
        for (const s of [-1, 0, 1])
          door.box(
            u + s * 0.043,
            0.424 + j * 0.063,
            face + 0.093,
            0.032,
            0.047,
            0.017,
            j === 0 && s === 1 ? rust : bone,
          );
      return;
    }
    case 'cabinet':
    case 'locker': {
      if (body) {
        if (part === 'frame') return casing(c, x, h, z, w, d, false);
        box(x, h / 2, z, w, h, d, frame);
      } else if (!part.empty) {
        for (let i = 1; i <= 2; i++) {
          const at = (h * i) / 3;
          const u = x + (i === 1 ? -1 : 1) * 0.16;
          box(u, at + 0.13, z + 0.055, 0.188, 0.22, 0.28, type === 'locker' ? leather : bone);
          box(u, at + 0.14, z + 0.055, 0.19, 0.047, 0.296, type === 'locker' ? trim : rust);
        }
      }
      const panel = (s: number) =>
        hinged(
          c,
          x + s * w * 0.464,
          face,
          -s * (type === 'locker' ? 1.18 : 1.34) * Math.max(0, travel - (s === 1 ? 0.12 : 0)),
        );

      for (const s of sides) {
        const door = panel(s);
        const u = x + s * w * 0.24;
        door.box(
          u,
          h / 2 - (part ? 0.06 : 0),
          face,
          w * 0.45,
          h - (part ? 0.26 : 0.14),
          0.08,
          type === 'locker' ? paint : steel,
        );
        door.box(x + s * 0.12, h * 0.47, face + 0.07, 0.05, 0.29, 0.07, trim);
        if (type === 'locker')
          for (let i = 0; i < 3; i++) door.box(u, top - 0.16 - i * 0.09, face + 0.05, w * 0.28, 0.04, 0.03, coal);
        else {
          door.box(u, top - 0.24, face + 0.05, w * 0.35, 0.35, 0.03, glazed(0x394a4c));
          for (let j = 0; j < 3; j++)
            door.box(u + 0.135 * (j - 1), top - 0.294, face + 0.071, 0.097, 0.136 + j * 0.038, 0.018, 0x627773);
        }
        for (const y of [0.27, h - 0.244]) door.box(x + s * w * 0.464, y, face + 0.032, 0.042, 0.158, 0.047, trim);
        door.box(u, 0.29, face + 0.044, w * 0.28, 0.068, 0.023, coal);
        door.box(u, 0.29, face + 0.056, w * 0.22, 0.024, 0.011, trim);
      }
      const label = x + (roll() < 0.5 ? -1 : 1) * w * 0.278;
      const door = panel(label > x ? 1 : -1);
      door.box(label, h * 0.574, face + 0.046, 0.32, 0.18, 0.018, bone);
      for (let j = 0; j < 6; j++)
        door.box(label - 0.103 + j * 0.039, h * 0.574, face + 0.057, roll() < 0.5 ? 0.011 : 0.023, 0.126, 0.009, ink);
      return;
    }
  }
}

/** Worn runner, access line and a few traces of the last shift. Site colours follow the same room seed
 * as the occupants' gear. The marks sit on the deck, leaving search lights and the stairwell unobstructed. */
export function dressRoom(c: Colony, room: Room, floor = 0, lit = true) {
  const { box, accent } = c;
  const roll = random(room.seed ^ Math.imul(floor + 1, 0x62a9d542));
  const home = room.use === 'home';
  const industrial = room.use === 'freight' || room.use === 'plant';
  const textile = cloth[Math.floor(roll() * cloth.length)]!;
  const colour = industrial ? yellow : home ? textile : accent;
  const storage = room.fittings.find(({ solid }) => solid.storage);
  if (!storage) return;
  const [x, z, w, d] = storage.solid,
    v = z + d / 2;
  const wide = Math.min(w + 0.58, room.w / 2 - x + 0.61);
  box(x, 0.019, v + 0.796, wide, 0.023, 1.5, home ? (textile >> 1) & 0x7f7f7f : ink);
  for (const side of sides) {
    box(x + side * (wide / 2 - 0.094), 0.034, v + 0.8, 0.057, 0.011, 1.43, colour);
    box(x, 0.034, v + 0.8 + side * 0.664, wide - 0.19, 0.011, 0.046, colour);
  }
  if (industrial) {
    for (let j = -2; j <= 2; j++) box(x + j * wide * 0.137, 0.036, v + 1.261, 0.082, 0.013, 0.23, colour, -0.61);
  } else {
    for (let j = 0; j < 4; j++) {
      const u = x + 0.117 * j,
        vary = v + 0.23 + roll() * 0.488;
      box(u, 0.045 + j * 0.004, vary, 0.23, 0.008, 0.301, j === 3 ? canvas : paper, roll() * 0.88 - 0.44);
    }
  }
  if (room.door === 0 || room.w < 10) return;
  // Maintenance strip on the rear wall above the desk or locker, outside all three window cuts.
  const y = Math.min(room.height - 0.28, 2.41),
    wall = room.z - room.d / 2 + 0.324;
  box(x, y, wall + 0.041, 1.38, 0.222, 0.087, steel);
  box(x, y, wall + 0.092, 1.18, 0.124, 0.037, lit && roll() > 0.28 ? lamp : trim);
  for (const s of sides) box(x + s * 0.616, y, wall + 0.112, 0.042, 0.182, 0.068, coal);
  for (let j = -1; j <= 1; j++) box(x + j * 0.326, y, wall + 0.122, 0.029, 0.164, 0.041, frame);
}
