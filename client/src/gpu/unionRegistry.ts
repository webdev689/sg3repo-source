// Registry of charters and shipyard showroom on Union Avenue.
import { FACTION_NAMES } from '../../../shared/armory.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { capitalHull, type Point } from './capitalHulls.ts';
import { hanging } from './unionProps.ts';
import type { DistrictMesh } from './districtMesh.ts';

export const showcases = factions.map((foundry, index) => ({
  foundry,
  x: index < 2 ? 3.4 : -3.4,
  z: 62.35 + (index % 2) * 3,
}));

const sides = [-1, 1],
  bronze = '#bb8151',
  brass = '#e5ac62',
  steel = '#526377',
  ink = '#152131',
  soot = '#0b1420',
  ochre = '#ffd091',
  jade = '#8fdac6',
  wine = '#832f36',
  oak = '#633a30';

// The registry's brass seal appears on the parapet, the counter and the wall behind Iona.
function seal(mesh: DistrictMesh, y: number, z: number, size: number) {
  const line = (a: number, b: number, endX: number, endY: number, radius: number, color: string) =>
    mesh.beam([a * size, y + b * size, z], [endX * size, y + endY * size, z], radius * size, color, 11);
  for (const signum of sides) {
    line(0, 0.7, 0.28 * signum, 0.07, 0.103, ochre);
    line(0.28 * signum, 0.07, 0, -0.57, 0.103, ochre);
    line(0.52 * signum, 0.43, 0.52 * signum, -0.17, 0.088, brass);
    line(0.52 * signum, -0.15, 0, -0.79, 0.088, brass);
    for (let k = 0; k < 3; k++) {
      const start = (0.71 - k * 0.054) * signum,
        end = (1.69 - 0.31 * k) * signum;
      line(start, 0.23 - k * 0.23, end, 0.4 - k * 0.26, 0.137, ochre);
    }
  }
}

function parapet(mesh: DistrictMesh) {
  // Canted pilasters carry the wings above a projecting brass cornice.
  mesh.box(0, 5.43, -64.45, 9.48, 0.5, 13.1, steel);
  mesh.box(0, 4.33, -58.45, 9.51, 2.52, 1, ink, 6);
  mesh.box(0, 3.04, -58.15, 8.98, 0.24, 1.33, bronze, 6);
  mesh.box(0, 3.08, -57.44, 8.95, 0.045, 0.049, ochre, 11);
  mesh.box(0, 4.18, -57.898, 6.69, 1.42, 0.105, soot);
  mesh.sign(0, 4.18, -57.82, 5.957, 1.03, 'UNIONMASTER', ochre, true);
  for (const y of [3.45, 4.91]) mesh.box(0, y, -57.824, 6.76, 0.047, 0.07, bronze, 6);
  mesh.box(0, 5.38, -58.01, 9.46, 0.33, 0.89, bronze, 6);
  mesh.box(0, 5.28, -57.561, 9.44, 0.054, 0.047, brass, 11);
  mesh.box(0, 6.99, -58.75, 8.63, 2.97, 1.25, steel, 6);
  mesh.box(0, 7, -58.05, 5.83, 2.91, 0.21, ink, 6);
  seal(mesh, 7.05, -57.86, 1.44);
  for (const side of sides) {
    mesh.box(side * 3.71, 4.18, -57.83, 0.175, 1.64, 0.15, brass, 6);
    for (let i = 0; i < 4; i++) mesh.box(side * (3.05 + i * 0.29), 7.2, -58.04, 0.14, 3.49 - 0.19 * i, 0.29, bronze, 6);
    mesh.box(side * 2.82, 7.19, -57.846, 0.064, 3.34, 0.084, ochre, 11);
    mesh.box(side * 4.18, 2.69, -57.95, 0.42, 5.38, 0.59, steel, 6);
    const x = side * 3.07;
    mesh.box(x, 1.52, -58.42, 3.28, 3.04, 0.63, wine, 2);
    mesh.block(x, -58.42, 3.28, 0.63);
    mesh.box(side * 2.86, 1.52, -58.07, 1.86, 2.96, 0.106, oak, 6);
    mesh.box(side * 2.86, 1.47, -57.99, 1.64, 2.95, 0.093, ink);
    for (const offset of sides) {
      mesh.box(side * 2.86 + offset * 0.756, 1.47, -57.914, 0.043, 2.78, 0.047, bronze);
      mesh.box(side * 2.86 + offset * 0.69, 1.47, -57.914, 0.018, 2.78, 0.047, bronze);
    }
    hanging(
      mesh,
      { base: side > 0 ? 3 : 0, mark: side > 0 ? 6 : 7, tint: side > 0 ? 0 : 1 },
      (across, rise) => [side * 2.86 - across, 1.79 + rise, -57.872],
      1.16,
    );
    for (const offset of sides)
      mesh.beam([side * 2.86 + offset * 0.42, 0.84, -57.89], [side * 2.86, 0.58, -57.89], 0.042, brass);
    mesh.block(side * 1.615, -57.9, 0.37, 0.47);
    mesh.box(side * 1.59, 1.43, -58.02, 0.32, 2.86, 0.49, steel, 6);
    mesh.box(side * 1.49, 1.36, -57.74, 0.064, 2.58, 0.076, jade, 11);
    mesh.beam([side * 1.48, 2.62, -57.77], [side * 1.03, 2.98, -57.77], 0.14, bronze);
    mesh.box(side * 1.67, 1.33, -57.73, 0.21, 0.46, 0.13, ink, 6);
    for (let k = 0; k < 3; k++) mesh.box(side * 1.67, 1.39 - k * 0.085, -57.658, 0.128, 0.025, 0.024, jade, 11);
    mesh.lamp(side * 2.38, 2.54, -57.54, 4.85, ochre, 1.23);
  }
  mesh.box(0, 2.879, -58.11, 2.61, 0.086, 0.18, '#fff0c9', 11);
  mesh.box(0, 0.024, -58.15, 2.72, 0.045, 0.8, ink, 6);
  for (const z of [-57.84, -58.46]) mesh.box(0, 0.052, z, 2.69, 0.018, 0.031, brass, 6);
}

function display(mesh: DistrictMesh, side: number, index: number) {
  const foundry = index + (side < 0 ? 2 : 0);
  const stand = showcases[foundry]!,
    x = stand.x,
    z = -stand.z;
  const accent = ['#e06455', '#69b8ee', '#66d59f', '#c3a0ec'][foundry]!;
  mesh.box(x, 1, z, 1.04, 0.19, 2.92, oak, 6);
  mesh.box(x, 1.11, z, 0.94, 0.062, 2.78, brass, 6);
  mesh.box(x, 1.16, z, 0.92, 0.064, 2.74, ink, 6);
  mesh.box(x - side * 0.417, 1.197, z, 0.022, 0.018, 2.57, accent, 11);
  for (const bias of sides) {
    mesh.box(x, 1.296, z + bias * 0.38, 0.096, 0.216, 0.08, bronze, 6);
    mesh.box(x, 1.192, z + bias * 0.38, 0.24, 0.06, 0.25, bronze, 6);
  }
  // Use exactly the same four Foundry hulls visible in orbit. Each copper
  // cradle holds a 1:16 model at eye height, aligned along the display case.
  const locate = ([a, b, lateral]: Point): Point => [x + lateral / 16, 1.47 + b / 16, z - a / 16];
  for (const face of capitalHull(foundry, true).faces) {
    const tail = locate(face.c);
    mesh.sheet(locate(face.a), locate(face.b), tail, tail, face.color, face.lit ? 11 : 6);
  }
  mesh.box(x - side * 0.518, 0.974, z, 0.031, 0.14, 0.58, ink, 6);
  for (let k = 0; k <= foundry; k++)
    mesh.box(x - side * 0.546, 0.97, z + (k - foundry * 0.5) * 0.084, 0.024, 0.082, 0.036, accent, 11);
  mesh.box(side * 4.17, 2.48, z, 0.12, 2.7, 2.62, ink);
  hanging(
    mesh,
    { base: foundry, mark: [6, 2, 5, 0][foundry]!, tint: [0, 1, 3, 4][foundry]! },
    (across, rise) => [4.054 * side, 2.94 + rise, z - side * across],
    0.89,
  );
  mesh.radialFace(
    [side * 4.05, 2.178, z],
    (side * Math.PI) / 2,
    2.32,
    0.311,
    FACTION_NAMES[stand.foundry].toUpperCase(),
    accent,
  );
  mesh.lamp(x - side * 0.67, 2.62, z, 3.8, accent, 0.63);
}

function gallery(mesh: DistrictMesh) {
  for (const signum of sides) {
    mesh.box(signum * 4.48, 2.64, -64.5, 0.38, 5.28, 12.82, steel);
    mesh.block(signum * 4.48, -64.5, 0.38, 12.82);
    mesh.box(signum * 3.41, 0.46, -64, 1, 0.92, 6, ink);
    mesh.block(signum * 3.41, -64, 1, 6);
    mesh.box(signum * 2.906, 0.12, -64, 0.053, 0.042, 6, brass, 11);
    for (let k = 0; k < 6; k++) {
      const z = -61.5 - k;
      mesh.box(signum * 2.913, 0.523, z, 0.056, 0.64, 0.95, oak, 2);
      mesh.box(signum * 2.874, 0.682, z, 0.06, 0.051, 0.31, bronze, 6);
    }
    for (const z of [60.86, 63.85, 66.85, 69.85]) {
      mesh.box(signum * 4.14, 2.69, -z, 0.23, 5.38, 0.34, bronze);
      mesh.beam([signum * 4.16, 3.64, -z], [signum * 2.83, 5.05, -z], 0.29, ink);
      mesh.beam([signum * 4.01, 3.54, -z], [signum * 2.72, 4.93, -z], 0.075, brass, 6);
      mesh.box(signum * 3.98, 2.75, -z, 0.12, 1.74, 0.097, ochre, 11);
    }
    display(mesh, signum, 0);
    display(mesh, signum, 1);
  }
  for (const z of [-60.86, -63.85, -66.85, -69.85]) {
    mesh.box(0, 5.054, z, 6.15, 0.31, 0.25, ink, 6);
    mesh.box(0, 4.917, z, 5.6, 0.12, 0.12, bronze, 6);
  }
  for (const z of [-61.2, -64.6, -68.6]) {
    const rise = z < -68 ? 0.684 : 0;
    for (const offset of sides) mesh.box(offset * 1.23, 4.411 + rise / 2, z, 0.034, 1.33 - rise, 0.034, bronze);
    mesh.box(0, 3.82 + rise, z, 3.18, 0.154, 0.31, ink, 6);
    mesh.box(0, 3.69 + rise, z, 3.02, 0.128, 0.2, ochre, 11);
    mesh.lamp(0, 3.53 + rise, z, 5.2, ochre, 0.92);
  }
  mesh.box(0, 0.027, -63.6, 2.58, 0.025, 8.86, wine, 2);
  for (const signum of sides) {
    for (const x of [1.13, 1.2]) mesh.box(signum * x, 0.043, -63.6, 0.033, 0.008, 8.86, brass, 2);
    for (const t of sides) mesh.beam([signum * 0.87, 0.054, -61.8], [0, 0.054, -61.8 + t * 0.87], 0.025, brass, 2);
  }
  mesh.box(0, 0.061, -61.8, 0.58, 0.009, 0.58, bronze, 2, Math.PI / 4);
}

function accounts(mesh: DistrictMesh) {
  mesh.box(0, 2.62, -70.98, 9.35, 5.24, 0.4, ink);
  mesh.box(0, 2.85, -70.74, 4.9, 1.08, 0.135, soot);
  mesh.sign(0, 2.85, -70.642, 4.3, 0.69, 'UNIONMASTER', ochre, true);
  seal(mesh, 4.17, -70.59, 0.69);
  mesh.lamp(0, 2.98, -69.5, 4.3, jade, 1);
  for (const signum of sides) {
    mesh.box(signum * 2.56, 2.6, -70.59, 0.12, 4.8, 0.3, brass, 6);
    mesh.box(signum * 3.46, 2.6, -70.58, 1.51, 4.86, 0.46, oak, 2);
    mesh.block(signum * 3.46, -70.58, 1.51, 0.46);
    for (let i = 0; i < 7; i++) {
      const y = 0.56 + i * 0.556;
      mesh.box(signum * 3.46, y, -70.31, 1.31, 0.068, 0.17, bronze, 6);
      for (let k = 0; k < 5; k++) {
        const x = signum * 3.46 + (k - 2) * 0.23;
        const h = 0.36 + ((k * 7 + i * 11) % 5) * 0.024;
        const color = [steel, ink, wine, oak, '#335957'][(i + k * 3) % 5]!;
        mesh.box(x, y + h / 2 + 0.024, -70.29, 0.21, h, 0.18, color);
        mesh.box(x, y + 0.29, -70.193, 0.143, 0.054, 0.038, i % 2 ? bronze : '#ddbd8e');
      }
    }
  }
  mesh.box(0, 0.49, -66.72, 4.46, 0.98, 0.53, oak, 2);
  mesh.box(0, 1, -66.72, 4.81, 0.11, 0.79, bronze);
  mesh.box(0, 1.067, -66.72, 4.78, 0.038, 0.772, '#5a352f', 6);
  mesh.box(0, 0.849, -66.434, 4.36, 0.04, 0.03, ochre, 11);
  mesh.box(0, 0.149, -66.434, 4.36, 0.08, 0.08, bronze, 6);
  mesh.box(0, 0.517, -66.402, 1.27, 0.61, 0.078, ink);
  seal(mesh, 0.523, -66.351, 0.32);
  for (const signum of sides) {
    for (let k = 0; k < 9; k++) mesh.box(signum * (0.753 + k * 0.171), 0.49, -66.424, 0.043, 0.58, 0.058, bronze, 6);
    const x = signum * 1.995;
    mesh.tube([x, 1.086, -66.72], [x, 1.141, -66.72], 0.17, bronze);
    mesh.tube([x, 1.11, -66.72], [x, 1.57, -66.72], 0.035, bronze);
    mesh.box(x, 1.617, -66.72, 0.368, 0.215, 0.229, ochre, 11);
    mesh.box(x, 1.738, -66.72, 0.39, 0.038, 0.248, bronze, 6);
    mesh.lamp(x, 1.628, -66.47, 2.04, ochre, 0.47);
  }
  // The charter ledger, desk stamp, reading terminal and loose slips stay
  // beside the speaker, outside the line of sight from the public stopping point.
  for (let i = 0; i < 4; i++) {
    const y = 1.096 + i * 0.093,
      x = i % 2 ? -1.44 : -1.427;
    mesh.box(x, y + 0.037, -66.72, 0.438, 0.081, 0.376, '#dbc497', 2);
    mesh.box(x, y + 0.078, -66.72, 0.468, 0.02, 0.4, i % 2 ? ink : wine);
    mesh.box(x, y + 0.04, -66.527, 0.461, 0.082, 0.024, i % 2 ? ink : wine);
    mesh.box(x, y + 0.04, -66.508, 0.119, 0.022, 0.01, brass);
  }
  mesh.box(-0.438, 1.095, -66.752, 0.422, 0.014, 0.48, '#f7ddb6', 2, 0.14);
  for (let k = 0; k < 5; k++) mesh.box(-0.434, 1.108, -66.9 + k * 0.041, 0.286, 0.007, 0.009, oak, 2, 0.14);
  mesh.tube([-0.865, 1.086, -66.72], [-0.865, 1.134, -66.72], 0.096, bronze);
  mesh.tube([-0.865, 1.134, -66.72], [-0.865, 1.257, -66.72], 0.036, wine);
  mesh.tube([-0.865, 1.242, -66.72], [-0.865, 1.274, -66.72], 0.063, wine);
  mesh.box(0.973, 1.144, -66.76, 0.474, 0.118, 0.32, ink, 6);
  mesh.box(0.973, 1.378, -66.76, 0.662, 0.418, 0.081, steel, 6);
  mesh.box(0.973, 1.378, -66.712, 0.616, 0.366, 0.023, '#113243', 6);
  for (let i = 0; i < 5; i++)
    mesh.box(0.926 - i * 0.017, 1.472 - i * 0.05, -66.695, 0.411 - i * 0.034, 0.019, 0.012, i ? jade : ochre, 11);
  mesh.block(0, -66.72, 4.81, 0.79);
  mesh.lamp(0, 2.83, -65.98, 4.1, ochre, 0.86);
}

export function registry(mesh: DistrictMesh) {
  parapet(mesh);
  gallery(mesh);
  accounts(mesh);
}
