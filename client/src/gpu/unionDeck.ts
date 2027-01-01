// One open deck. The programmable tiles occupy the same two-metre grid the
// Unionmaster sells against. Station footprints stay outside the grid.
import { tints, destinations } from '../../../shared/union/catalog.ts';
import type { Frigate, Sigil } from '../../../shared/union/types.ts';
import { PLANETS, type Terrain } from '../../../shared/war/galaxy.ts';
import { courtLights } from './courtLamps.ts';
import { courtSight } from './courtSight.ts';
import { DistrictMesh } from './districtMesh.ts';
import type { City, Person } from './raumData.ts';
import type { V } from './raumPath.ts';
import { contact, fern, lantern, library } from './unionJoinery.ts';
import { furnish, hanging, type UnionSeat } from './unionProps.ts';

const sides = [-1, 1];
const dark = '#202738',
  metal = '#394455',
  oak = '#724b3e',
  brass = '#cc9254',
  wool = '#7e3035';
const warm = '#ffd093',
  cold = '#8be6e8';
const terrain: Record<Terrain, V> = {
  spore: [0.58, 1.2, 0.72],
  frost: [0.69, 1.04, 1.33],
  ocean: [0.49, 0.84, 1.29],
  desert: [1.5, 0.96, 0.56],
  cinder: [1.58, 0.56, 0.37],
  crystal: [1.2, 0.84, 1.42],
  storm: [0.87, 0.76, 1.21],
  gas: [1.29, 0.91, 0.64],
};
export const deckStations = [
  { place: 'vendor', name: 'Unionmaster', x: -14.8, z: 0 },
  { place: 'map', name: 'Galactic map', x: 14.15, z: 0 },
  { place: 'layout', name: 'Furnish deck', x: 4, z: 11.5 },
  { place: 'exit', name: 'Disembark', x: 0, z: 12 },
] as const;

function parquet(mesh: DistrictMesh, ship: Frigate) {
  mesh.box(0, -0.24, 0, 32, 0.46, 25, '#261b1e');
  // Stagger the end grain. Small sheets let placed furniture darken the
  // boards under it, even in a room lit entirely by lamps.
  const wood = ['#81503b', '#744235', '#764539', '#8a5135', '#885740', '#714431', '#814732'];
  for (let row = 0; row < 80; row++) {
    const z = row * 0.3125 - 12.5;
    const offset = (row * 3 + Math.floor(row / 3)) % 7;
    for (let i = 0; i < 64; i++) {
      const j = Math.floor((i + offset) / 7),
        x = i * 0.5 - 16,
        a = x + ((i + offset) % 7 === 0 ? 0.011 : 0),
        b = x + ((i + offset) % 7 === 6 ? 0.49 : 0.5);
      mesh.sheet(
        [a, 0.012, z],
        [a, 0.012, z + 0.3],
        [b, 0.012, z + 0.3],
        [b, 0.012, z],
        wood[(j * 5 + row * 3 + Math.floor(row / 4)) % wood.length]!,
      );
    }
  }
  contact(mesh.finish(), ship.props);
  const runner = '#2a222f',
    border = '#d88f57';
  mesh.box(0, 0.023, 0, 1.91, 0.018, 24, runner, 2);
  mesh.box(0, 0.036, 0, 1.62, 0.011, 24, wool, 2);
  mesh.box(0, 0.035, 0, 27, 0.022, 1.91, runner, 2);
  mesh.box(0, 0.052, 0, 27, 0.013, 1.62, wool, 2);
  for (const side of sides) {
    for (const k of [0.635, 0.823, 0.89]) {
      mesh.box(side * k, 0.048, 0, k > 0.8 ? 0.034 : 0.016, 0.01, 24, border, 2);
      mesh.box(0, 0.064, side * k, 27, 0.01, k > 0.8 ? 0.034 : 0.016, border, 2);
    }
    for (let i = 2; i < 12; i++) {
      const offset = side * i;
      for (const k of [-0.721, 0.721]) {
        mesh.box(k, 0.051, offset, 0.085, 0.01, 0.085, border, 2, Math.PI / 4);
        mesh.box(offset, 0.068, k, 0.085, 0.01, 0.085, border, 2, Math.PI / 4);
      }
    }
    mesh.box(side * 14, 0.025, 0, 0.088, 0.05, 23.96, brass, 6);
    mesh.box(0, 0.025, side * 11.27, 28, 0.05, 0.088, brass, 6);
  }
  for (const [i, radius] of [1.28, 1.22, 1.17, 0.97, 0.91].entries()) {
    mesh.box(
      0,
      0.082 + 0.01 * i,
      0,
      2 * radius,
      0.01,
      2 * radius,
      [runner, border, wool, border, runner][i]!,
      2,
      Math.PI / 4,
    );
  }
  for (let i = 0; i < 8; i++) {
    const theta = (i * Math.PI) / 4;
    const placePoint = (radius: number, t: number): V => [radius * Math.cos(t), 0.136, radius * Math.sin(t)];
    mesh.sheet(
      placePoint(0, theta),
      placePoint(0.36, theta + Math.PI / 8),
      placePoint(i % 2 ? 0.75 : 1, theta),
      placePoint(0.36, theta - Math.PI / 8),
      i % 2 ? brass : warm,
    );
  }
}

function shell(mesh: DistrictMesh, ship: Frigate, sigil: Sigil, light: string, paint: string) {
  parquet(mesh, ship);
  for (const side of sides) {
    mesh.box(15.85 * side, 3.89, 0, 0.38, 7.91, 25, dark, 6);
    mesh.block(15.68 * side, 0, 0.99, 25);
    mesh.block(0, 12.34 * side, 32, 0.64);
    mesh.box(side * 15.43, 0.55, 0, 0.39, 1.09, 24.72, oak, 2);
    mesh.box(side * 15.37, 1.14, 0, 0.44, 0.089, 24.72, brass, 6);
    mesh.box(side * 15.37, 4.77, 0, 0.44, 0.42, 24.72, oak);
    mesh.box(side * 15.34, 4.52, 0, 0.44, 0.044, 24.72, light, 11);
    for (const z of [-11, -5, -2.38, 2.38, 5, 11]) {
      mesh.box(side * 15.42, 3.84, z, 0.42, 7.67, 0.52, metal, 6);
      mesh.beam([side * 15.37, 4.96, z], [side * 12.56, 7.49, z], 0.51, metal);
      mesh.beam([side * 15.01, 4.96, z], [side * 12.24, 7.49, z], 0.09, light, 11);
      mesh.box(side * 15.17, 3.18, z, 0.092, 3.69, 0.17, brass);
      if (Math.abs(z) > 3) {
        lantern(mesh, (x, y, length) => [side * 14.93 + x, 2.24 + y, z + length], 0.231, 0.92);
        mesh.lamp(side * 14.33, 2.7, z, 6.7, light, 0.81);
      }
    }
    // Forward arboretum. A second row of tall leaves breaks the window edge.
    for (const z of [3.72, 8.21]) {
      const w = z > 5 ? 4.71 : 1.72;
      mesh.block(side * 14.79, z, 1.04, w);
      mesh.box(side * 14.79, 0.48, z, 1, 0.91, w, oak, 2);
      mesh.box(side * 14.79, 0.93, z, 1.04, 0.087, w + 0.04, brass, 6);
      mesh.box(side * 14.79, 0.985, z, 0.84, 0.046, w - 0.18, dark);
      mesh.box(side * 14.255, 0.31, z, 0.078, 0.043, w - 0.14, warm, 11);
      for (let i = 0; i < (z > 5 ? 5 : 2); i++) {
        const offsetZ = z - (w - 0.87) * 0.5 + i * 0.947;
        fern(mesh, (x, h, length) => [side * 14.79 + x, h + 1, offsetZ + length], i % 2 ? 1.48 : 1.06, side * i);
      }
    }
    library(mesh, side, paint);
  }
  mesh.box(0, 7.87, 0, 32, 0.49, 25, dark);
  for (let i = -15; i <= 15; i++) {
    mesh.box(i, 7.54, 0, 0.959, 0.14, 24.54, i % 3 === 0 ? '#462c2c' : '#503632', 2);
  }
  for (const z of [-11, -5.4, 0, 5.4, 11]) {
    mesh.box(0, 7.28, z, 30, 0.46, 0.33, metal, 6);
    mesh.box(0, 7.02, z, 29, 0.068, 0.11, brass, 6);
  }
  for (const x of [-11, -5.5, 0, 5.5, 11]) {
    mesh.box(x, 7.33, 0, 0.33, 0.49, 24.57, metal, 6);
    mesh.box(x, 7.04, 0, 0.27, 0.075, 24.2, paint, 2);
    for (const z of [-5.4, 5.4]) {
      const height = x === 0 ? 5.01 : 4.39;
      mesh.tube([x, 7.32, z], [x, height + 0.54, z], 0.033, brass);
      mesh.tube([x, 6.85, z], [x, 7.14, z], 0.22, dark);
      lantern(mesh, (acrossX, y, alongZ) => [x + acrossX, height + y, z + alongZ], 0.45, 0.62);
      mesh.lamp(x, height - 0.12, z, 9.8, '#ffc88b', 1.03);
      if (x !== 0) {
        const a = x + Math.sign(x) * 0.72;
        mesh.tube([x, 6.51, z], [a, 6.51, z], 0.027, brass);
        mesh.tube([a, 6.51, z], [a, height - 0.19, z], 0.021, brass);
        lantern(mesh, (acrossX, y, alongZ) => [a + acrossX, height - 0.6 + y, z + alongZ], 0.235, 0.46);
      }
    }
  }
  // Broad continuous observation window with a brass handrail and sloping shoulders.
  mesh.box(0, 0.29, 12.36, 32, 0.55, 0.6, dark);
  mesh.box(0, 7.25, 12.36, 32, 0.86, 0.6, dark);
  mesh.box(0, 6.71, 12, 21.56, 0.38, 0.87, metal, 6);
  mesh.box(0, 6.51, 12, 21.56, 0.046, 0.089, light, 11);
  for (const side of sides) {
    mesh.box(side * 14.44, 3.62, 12.36, 3.1, 7.28, 0.61, metal, 6);
    mesh.beam([side * 12.94, 4.54, 12.2], [side * 10.67, 6.92, 12.2], 0.64, metal);
    mesh.beam([side * 12.58, 4.51, 12.16], [side * 10.49, 6.65, 12.16], 0.069, light, 11);
    mesh.box(side * 12.86, 3.55, 12.25, 0.25, 6.32, 0.81, brass, 6);
    const acrossX = side * 14.05;
    mesh.box(acrossX, 3.45, 11.95, 1.83, 5.87, 0.087, paint, 2);
    mesh.box(acrossX, 3.45, 11.89, 1.57, 5.68, 0.035, '#262132', 2);
    hanging(mesh, sigil, (x, y) => [x + acrossX, 3.28 + y, 11.85], 1.36);
    for (const k of [3.4, 9.5]) mesh.box(side * k, 0.69, 12.1, 0.059, 0.66, 0.062, brass);
    mesh.block(side * 10.65, 11.61, 3.93, 0.76);
    mesh.box(side * 10.65, 0.325, 11.61, 3.93, 0.59, 0.76, oak, 2);
    mesh.box(side * 10.65, 0.606, 11.61, 4, 0.066, 0.78, brass, 6);
    mesh.box(side * 10.65, 0.648, 11.61, 3.92, 0.033, 0.62, dark, 2);
    mesh.box(side * 10.65, 0.21, 11.21, 3.81, 0.044, 0.044, warm, 11);
    for (let i = 0; i < 5; i++) {
      const x = side * (9.07 + i * 0.79);
      fern(mesh, (acrossX, y, length) => [x + acrossX, 0.66 + y, 11.61 + length], 0.55 + 0.176 * i, i);
    }
    mesh.lamp(side * 10.62, 1.6, 11.04, 4.6, warm, 0.83);
    mesh.lamp(side * 4.4, 2.1, 12.51, 7.46, '#7dbdfa', 0.63);
  }
  mesh.box(0, 0.98, 12.1, 26, 0.062, 0.07, brass);
  mesh.box(0, 0.53, 12, 26, 0.08, 0.11, light, 11);
  mesh.box(0, 3.78, -12.4, 32, 7.88, 0.42, metal, 6);
}

function counter(mesh: DistrictMesh, sigil: Sigil, paint: string) {
  // A work counter with the crew's ledger, medical cases and a receipt terminal.
  mesh.box(-13.96, 0.48, 0, 0.61, 0.96, 3.7, oak);
  mesh.box(-13.96, 0.997, 0, 0.79, 0.085, 3.92, brass, 6);
  mesh.box(-13.96, 1.068, 0, 0.79, 0.059, 3.92, '#553236', 2);
  mesh.block(-13.96, 0, 0.79, 3.92);
  mesh.block(-14.8, 0, 0.53, 0.58);
  mesh.box(-15.12, 2.61, 0, 0.164, 0.849, 4.39, dark);
  mesh.radialFace([-15, 2.61, 0], -Math.PI / 2, 3.7, 0.51, 'UNIONMASTER', warm);
  mesh.lamp(-13.76, 2.67, 0, 5.61, warm, 0.91);
  for (const side of sides) {
    mesh.box(-15.032, 2.61 + side * 0.405, 0, 0.051, 0.063, 4.39, brass, 6);
    mesh.box(-13.632, 0.521, side * 1.19, 0.084, 0.681, 1.17, '#40242c', 2);
    for (const i of [-2, -1, 0, 1, 2]) mesh.box(-13.581, 0.523, side * 1.19 + i * 0.202, 0.041, 0.599, 0.157, oak, 2);
  }
  mesh.box(-13.626, 0.542, 0, 0.08, 0.781, 0.927, paint, 2);
  mesh.box(-13.579, 0.543, 0, 0.038, 0.71, 0.819, dark, 2);
  hanging(mesh, sigil, (x, y) => [-13.54, 0.543 + y, x], 0.699);
  for (let i = 0; i < 4; i++) {
    const x = -13.976,
      y = 1.159 + i * 0.132,
      z = 1.526 - 0.06 * (i % 2);
    mesh.box(x, y, z, 0.48, 0.112, 0.598, i % 2 ? paint : metal, 2);
    mesh.box(x + 0.233, y, z, 0.031, 0.039, 0.179, warm);
    mesh.box(x, y, z + 0.299, 0.451, 0.089, 0.024, '#ac8d6b');
  }
  mesh.box(-13.981, 1.201, -1.274, 0.359, 0.202, 0.699, metal, 6);
  mesh.box(-13.991, 1.395, -1.274, 0.13, 0.312, 0.737, dark, 6);
  mesh.box(-13.916, 1.395, -1.274, 0.031, 0.251, 0.651, '#19464b', 11);
  for (let i = 0; i < 4; i++)
    mesh.box(-13.894, 1.474 - i * 0.055, -1.341, 0.027, 0.019, [0.37, 0.46, 0.26, 0.334][i]!, cold, 11);
  mesh.box(-13.961, 1.116, 0, 0.413, 0.037, 0.671, '#a37f64', 2, -0.17);
  mesh.box(-13.807, 1.147, 0.124, 0.482, 0.025, 0.021, brass, 6, -0.33);
}

function stern(mesh: DistrictMesh, sigil: Sigil, light: string, paint: string) {
  // The aft workbench has an open plan, a lighted cutting mat and spools.
  mesh.box(4, 0.52, -11.5, 2.99, 1.04, 0.68, oak);
  mesh.box(4, 1.071, -11.5, 3.03, 0.073, 0.71, metal, 6);
  mesh.box(4, 1.118, -11.5, 1.441, 0.028, 0.641, '#2b8d8d', 11);
  for (let i = 0; i < 11; i++) mesh.box(3.344 + i * 0.131, 1.14, -11.5, 0.018, 0.014, 0.627, cold, 11);
  for (let i = 0; i < 5; i++) mesh.box(4, 1.144, -11.743 + i * 0.119, 1.42, 0.012, 0.018, cold, 11);
  mesh.block(4, -11.5, 3.04, 0.71);
  mesh.box(4, 2.2, -12.161, 2.92, 0.557, 0.081, dark);
  mesh.sign(4, 2.2, -12.11, 2.52, 0.38, 'FURNISH', warm, true);
  mesh.lamp(4, 1.932, -11.134, 3.97, warm, 0.867);
  mesh.box(0, 3.77, -12.167, 3.541, 0.71, 0.101, dark);
  mesh.sign(0, 3.7, -12.1, 2.29, 0.36, 'AIRLOCK', cold, true);
  for (const side of sides) {
    mesh.box(4 + side * 0.691, 0.51, -11.138, 1.311, 0.841, 0.058, '#3e2626');
    for (let i = 0; i < 3; i++) {
      const x = 4 + side * 0.694,
        y = 0.23 + i * 0.276;
      mesh.box(x, y, -11.095, 1.243, 0.234, 0.061, oak, 2);
      mesh.box(x, y + 0.04, -11.056, 0.382, 0.047, 0.043, brass, 6);
      const end = i * 0.158 - 11.663;
      mesh.tube([4 + side * 1.054, 1.197, end], [4 + side * 1.333, 1.197, end], 0.086, [warm, paint, brass][i]!, 2);
    }
    mesh.box(side * 0.82, 1.56, -12.02, 1.61, 3.12, 0.18, dark);
    mesh.box(side * 1.53, 1.55, -11.91, 0.049, 2.95, 0.07, cold, 11);
    mesh.box(side * 0.85, 1.85, -11.91, 1.12, 0.56, 0.05, metal, 6);
    mesh.box(side * 0.85, 1.85, -11.873, 0.993, 0.434, 0.029, '#16394a', 11);
    mesh.box(side * 0.85, 2.018, -11.85, 0.949, 0.027, 0.046, cold, 11);
    mesh.box(side * 0.75, 0.841, -11.896, 0.986, 1.103, 0.081, metal, 6);
    for (let i = 0; i < 6; i++) mesh.box(side * 0.75, 0.503 + i * 0.089, -11.848, 0.799, 0.037, 0.033, dark);
    mesh.box(side * 1.769, 1.624, -11.904, 0.337, 3.19, 0.31, dark, 6);
    mesh.box(side * 1.77, 1.374, -11.741, 0.291, 0.422, 0.103, brass, 6);
    mesh.box(side * 1.77, 1.374, -11.684, 0.226, 0.331, 0.036, dark, 6);
    mesh.box(side * 1.77, 1.426, -11.657, 0.172, 0.085, 0.019, cold, 11);
    mesh.beam([side * 1.83, 2.764, -11.9], [side * 1.095, 3.37, -11.9], 0.24, metal, 6);
    mesh.box(side * 4.154, 3.455, -12.03, 4.123, 0.239, 0.296, dark);
    mesh.box(side * 4.154, 3.391, -11.874, 3.891, 0.071, 0.071, light, 11);
    for (const x of [6.414, 12.233, 14.63]) {
      mesh.box(side * x, 3.551, -12.001, 0.352, 7.1, 0.372, dark, 6);
      mesh.box(side * x, 3.552, -11.803, 0.146, 6.643, 0.058, brass, 6);
    }
    const center = side * 9.33;
    mesh.box(center, 4.22, -12, 5.18, 5.23, 0.22, paint, 2);
    mesh.tube([center - 2.84, 6.913, -11.889], [center + 2.84, 6.913, -11.889], 0.093, brass);
    for (const edge of sides) {
      mesh.box(center + edge * 2.497, 4.235, -11.866, 0.086, 5.19, 0.06, brass);
      mesh.sheet(
        [center, 1.629, -11.892],
        [center, 1.039, -11.892],
        [center + edge * 2.589, 1.543, -11.892],
        [center + edge * 2.589, 1.629, -11.892],
        paint,
        2,
      );
    }
    hanging(mesh, sigil, (x, y) => [center - x, 4.21 + y, -11.838], 4.22);
    mesh.lamp(center, 4.21, -10.72, 5.1, warm, 0.88);
  }
  mesh.box(0, 3.32, -11.918, 2.399, 0.251, 0.269, metal, 6);
  mesh.box(0, 3.258, -11.79, 1.919, 0.052, 0.076, cold, 11);
  mesh.lamp(0, 2.78, -10.53, 5.4, light, 1.09);
}

function stations(mesh: DistrictMesh, ship: Frigate, sigil: Sigil, light: string, paint: string) {
  counter(mesh, sigil, paint);
  stern(mesh, sigil, light, paint);
  // Starboard chart table with a miniature orrery. Each upgrade adds a brass orbit.
  // Keep every orbit below the use ray at 1.75 metres.
  mesh.block(14.15, 0, 1.72, 1.72);
  const tier = (bottom: number, top: number, radius: number, color: string, mat = 6) =>
    mesh.tube([14.15, bottom, 0], [14.15, top, 0], radius, color, mat, 16);
  tier(0.025, 0.93, 0.68, metal);
  tier(0.062, 0.17, 0.782, dark);
  tier(0.18, 0.214, 0.72, cold, 11);
  tier(0.762, 0.869, 0.707, brass);
  tier(0.93, 1.04, 0.91, brass);
  tier(1.04, 1.07, 0.84, '#28546a', 11);
  tier(1.07, 1.08, 0.733, '#193845', 11);
  mesh.lamp(14.15, 1.74, 0, 5.78, cold, 1.04);
  mesh.box(15.112, 2.78, 0, 0.172, 0.831, 4.398, dark);
  mesh.radialFace([15, 2.78, 0], Math.PI / 2, 4.1, 0.52, 'GALACTIC MAP', cold);
  for (let i = 0; i < 16; i++) {
    const yaw = (i * Math.PI) / 8;
    mesh.box(14.15 + 0.781 * Math.sin(yaw), 1.08, 0.781 * Math.cos(yaw), 0.038, 0.018, 0.086, cold, 11, yaw);
  }
  for (let level = 0; level < ship.level; level++) {
    const radius = 0.34 + level * 0.17;
    const point = (i: number): V => [
      14.15 + Math.cos((i * Math.PI) / 10) * radius,
      1.418 + Math.sin((i * Math.PI) / 10 + level * 0.85) * radius * 0.341,
      radius * Math.sin((i * Math.PI) / 10),
    ];
    for (let i = 0; i < 20; i++) mesh.beam(point(i), point(i + 1), 0.013, level ? brass : cold, 11);
    mesh.box(...point(level * 7 + 1), 0.092, 0.092, 0.092, light, 11);
  }
  for (let i = -3; i <= 3; i++)
    tier(1.398 + i * 0.04, 1.438 + i * 0.04, Math.sqrt(0.0225 - i * i * 0.0016), i % 2 ? warm : '#ffb34f', 11);
}

export function buildUnionDeck(source: City, ship: Frigate, sigil: Sigil) {
  const vendor: Person = {
    id: 'ship-steward',
    name: 'Steward Pell',
    role: 'Unionmaster',
    outfit: 24,
    lines: [],
    track: [[-14.8, 0, Math.PI / 2, 'idle', 0]],
  };
  const city: City = {
    ...source,
    blocks: [],
    people: [vendor],
    parts: [],
    lights: [],
    glows: [],
    movers: [],
    flora: [],
  };
  delete city.pulse;
  const mesh = new DistrictMesh(city, 'north', (label) => {
    const [x, y, w, h] = source.tex['lettering.' + label] ?? [0, 0, 0, 0];
    return [x / 2048, y / 2048, w / 2048, h / 2048];
  });
  const paint = tints[ship.paint]!,
    light = tints[ship.light]!;
  shell(mesh, ship, sigil, light, paint);
  stations(mesh, ship, sigil, light, paint);
  const seats: UnionSeat[] = [];
  for (const prop of ship.props) furnish(mesh, prop, sigil, seats);
  const vertices = mesh.finish();
  city.parts.push({
    id: 'Union deck',
    first: 0,
    count: vertices.length / 12,
    track: [],
    min: [-16, 0, -13],
    max: [16, 9, 13],
  });
  const sight = courtSight(city, [vertices]);
  const planet = PLANETS.get(ship.planet);
  const tint = planet ? terrain[planet.terrain] : [1, 1, 1];
  const sky = [...tint, -2 - destinations.indexOf(ship.planet)];
  return { city, vertices, sight, seats, sky, vendor, lights: courtLights(city.lights) };
}
export type UnionDeck = ReturnType<typeof buildUnionDeck>;
