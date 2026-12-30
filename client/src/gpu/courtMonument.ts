import { relayColors } from '../platform/relay.ts';
import type { City } from './raumData.ts';
import type { DistrictMesh } from './districtMesh.ts';
import type { V } from './raumPath.ts';
import { amber, brass, coal, frost, glow, ink, iron, metal, sides, slate, steel } from './industrialFrame.ts';
import { atelierPlot } from './marketPlan.ts';

export const memorialScale = 1.46;
const base = 4.68;
const screen = 4.86;
const silver = '#c7d5cf';
const name = 'Sol memorial';
const belongs = (id: string) => id === name || id.startsWith(name + ' / ');

// The public plinth shows real names only. The first atlas bake and a change
// of commander share the same three cells, including the empty state.
export const nameRows = (names: readonly string[]) =>
  Array.from({ length: 3 }, (_empty, i) => names[i]?.trim().toUpperCase() ?? '');

export function engraveRow(
  pen: OffscreenCanvasRenderingContext2D,
  row: number,
  title: string,
  width: number,
  height: number,
) {
  pen.clearRect(0, 0, width, height);
  const x = width / 2,
    y = height / 2;
  if (title) {
    pen.font = 'bold 40px DM, monospace';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = '#281c14';
    pen.fillText(title, x, y + 2, width - 16);
    pen.fillStyle = '#ffe6b9';
    pen.fillText(title, x, y - 1, width - 16);
    return;
  }
  // Fine brass engraving, with a single solar point in the central band.
  const span = row === 1 ? 187 : 128;
  for (const side of sides) {
    const start = side < 0 ? x - span : x + 35;
    pen.fillStyle = '#ae875a';
    pen.fillRect(start, y - 1, span - 35, 2);
    pen.fillStyle = '#dbbb86';
    pen.fillRect(x + side * (span + 7) - 3, y - 3, 6, 6);
  }
  const radius = row === 1 ? 21 : 7;
  pen.fillStyle = row === 1 ? '#ffe6b9' : '#bc925c';
  for (let i = -radius; i <= radius; i++) {
    const half = Math.round((radius - Math.abs(i)) ** 2 / radius);
    pen.fillRect(x - half, y + i, half * 2 + 1, 1);
  }
}

/** Keep the authored, independently turning meridian, equator and ecliptic.
 * Each pivots at the same origin. Scale in part space so the original motion,
 * sunlight, shadow and attached beacons stay registered from every angle. */
export function raiseMemorial(city: City, vertices: Float32Array) {
  const scale = (point: V) => {
    point[0] *= memorialScale;
    point[1] *= memorialScale;
    point[2] *= memorialScale;
  };
  for (const part of city.parts.filter((part) => belongs(part.id))) {
    for (let i = part.first * 12, end = i + part.count * 12; i < end; i += 12) {
      for (let j = i; j < i + 3; j++) vertices[j] = vertices[j]! * memorialScale;
    }
    scale(part.min);
    scale(part.max);
  }
  for (const lamp of [...city.lights, ...city.glows]) {
    const [point, , , , parent] = lamp;
    if (parent ? belongs(parent) : Math.hypot(point[0], point[2]) < 3 && point[1] > 0 && point[1] < 4.3) {
      scale(point);
      lamp[1] *= memorialScale;
    }
  }
  // Replace the three coarse crossed blocks at the pivot with the new plinth.
  city.blocks = city.blocks.filter(({ x, z }) => x !== 0 || z !== 0);
}

// Clockwise from Arrivals. Each station has its own outward normal and tangent.
// The screen, player aim, compass and footings all use these same world axes.
export const terminals = Array.from({ length: 8 }, (_station, i) => {
  const yaw = -(i * Math.PI) / 4;
  const normalX = -Math.sin(yaw),
    normalZ = Math.cos(yaw);
  return { yaw, nx: normalX, nz: normalZ, x: normalX * screen, z: normalZ * screen, y: 1.5, width: 2.15, height: 0.92 };
});

export function memorialRing(mesh: DistrictMesh) {
  mesh.tube([0, 0, 0], [0, 0.105, 0], 4.8, iron, metal, 48);
  for (const [i, terminal] of terminals.entries()) {
    const { nx: normalX, nz: normalZ, yaw, y, width, height } = terminal;
    // A north-facing DistrictMesh reverses world Z.
    const place = (across: number, rise: number, radius: number): V => [
      normalX * radius + normalZ * across,
      rise,
      normalX * across - normalZ * radius,
    ];
    const box = (
      across: number,
      rise: number,
      radius: number,
      w: number,
      h: number,
      depth: number,
      color: string,
      mat = metal,
    ) => mesh.box(...place(across, rise, radius), w, h, depth, color, mat, yaw);
    if (i < 4) mesh.block(0, 0, 3.59, 8.94, yaw);

    // Bronze name fascia. The same three live name slots can be read around the ring.
    box(0, 2.49, 4.02, 2.99, 1.09, 0.23, coal);
    // A cast return runs down to each pedestal. The upright trim and the
    // inset amber light sit on the return even from a grazing angle.
    for (const side of sides) {
      box(side * 1.35, 2.49, 4.14, 0.22, 1.08, 0.085, '#47382c');
      for (const h of [2.08, 2.9]) box(side * 1.316, h, 4.19, 0.065, 0.065, 0.042, brass);
    }
    for (const side of sides) {
      box(side * 1.44, 2.49, 4.18, 0.065, 1.04, 0.06, brass);
      mesh.beam(place(side * 1.24, 0.13, 4.12), place(side * 1.39, 2.82, 3.98), 0.15, iron);
      mesh.beam(place(side * 1.22, 0.2, 4.12), place(side * 0.94, 0.95, 4.71), 0.1, steel);
      box(side * 1.26, 2.49, 4.19, 0.032, 0.62, 0.055, amber, glow);
    }
    for (let row = 0; row < 3; row++) {
      const h = 2.8 - row * 0.31;
      box(0, h, 4.15, 2.39, 0.28, 0.04, '#463229');
      mesh.radialFace(place(0, h, 4.18), yaw, 2.23, 0.21, 'REMEMBRANCE 0' + row, '#ffe1a9');
    }
    box(0, 3.08, 4.02, 3.08, 0.095, 0.35, brass);
    box(0, 3.02, 4.18, 2.36, 0.027, 0.04, amber, glow);

    // Enclosed pedestal, contact rail, recessed keys and ribbed side grips.
    const [x, , z] = place(0, 0, base);
    mesh.block(x, z, width + 0.14, 0.94, yaw);
    box(0, 0.11, base, width + 0.14, 0.22, 0.94, iron);
    box(0, 0.23, base, 1.94, 0.08, 0.79, brass);
    box(0, 0.61, base, 1.81, 0.79, 0.62, slate);
    mesh.radialFace(place(0, 0.37, 5.08), yaw, 0.75, 0.15, 'market.counter' + atelierPlot);
    box(0, 0.62, 5, 1.32, 0.51, 0.07, ink);
    for (let j = 0; j < 4; j++) box(0, 0.46 + j * 0.11, 5.04, 1.08, 0.05, 0.06, iron);
    for (const side of sides) {
      mesh.beam(place(side * 0.78, 0.45, 4.91), place(side * 0.9, 0.97, 5.09), 0.115, iron, metal);
      box(side * 0.77, 0.57, 5, 0.067, 0.4, 0.045, iron);
    }
    box(0, 0.99, base, width + 0.08, 0.14, 0.95, steel);
    box(0, 1.06, 5, 1.81, 0.03, 0.29, coal);
    for (let j = 0; j < 3; j++) {
      const radius = 4.92 + j * 0.083;
      for (const side of sides) box(side * 0.34, 1.079, radius, 0.64 - j * 0.04, 0.017, 0.05, j === 2 ? silver : steel);
    }
    // These four raised keys mirror the four quadrants on the display.
    for (const [index, light] of relayColors.entries()) {
      const x = 0.75 + (index % 2) * 0.103,
        radius = index < 2 ? 4.94 : 5.052;
      box(x, 1.08, radius, 0.091, 0.036, 0.091, iron);
      box(x, 1.104, radius, 0.068, 0.015, 0.067, light, glow);
    }
    // The smaller display carries the live daily samples from the retired Atelier.
    box(0, y, screen - 0.13, width, height, 0.22, coal);
    mesh.radialFace(place(-0.413, y, screen), yaw, 1.25, 0.76, 'market.back0');
    mesh.radialFace(place(0.638, y, screen), yaw, 0.79, 0.45, 'market.back' + atelierPlot);
    mesh.radialFace(place(0.638, y + 0.304, screen), yaw, 0.79, 0.145, 'market.awning' + atelierPlot);
    box(0.635, y - 0.319, screen, 0.73, 0.024, 0.016, brass);
    box(0.221, y, screen, 0.014, 0.78, 0.018, steel);
    for (const side of sides) {
      box(side * 1.09, y, screen - 0.13, 0.095, 0.99, 0.28, iron);
      box(side * 1.09, y, screen + 0.02, 0.035, 0.63, 0.025, frost, glow);
      box(side * 0.92, 0.65, 4.96, 0.08, 0.72, 0.11, brass);
      box(side * 0.81, 0.99, 5.16, 0.39, 0.034, 0.035, frost, glow);
      // Approach marks sit flush with the existing astronomical pavement.
      mesh.beam(place(0, 0.062, 5.56), place(side * 0.31, 0.062, 5.73), 0.035, frost, glow);
      box(side * 1.08, 0.06, 5.53, 0.055, 0.022, 0.56, brass);
    }
    box(0, 1.98, screen - 0.13, width + 0.17, 0.08, 0.37, steel);
    box(0, 1.94, screen + 0.06, 1.29, 0.024, 0.033, frost, glow);
    mesh.lamp(...place(0, 1.55, 5.13), 1.85, frost, 0.54);
  }
}
