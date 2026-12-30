// Mira's roof is canvas over five brass bows. The cloth sags between them.
// Coordinates share the worktop origin used for interaction and pedestrian clearance.
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides } from './industrialFrame.ts';
import { finish } from './marketSigns.ts';
import type { Part } from './raumData.ts';
import { atelierPlot, shopPoint } from './marketPlan.ts';
import type { V } from './raumPath.ts';

const [ink, blue, bronze, mint] = finish.atelier;
const silk = ['#126669', '#23817e', '#164256', '#173347', '#234a53', '#0e716e', '#166c73', '#235364'];
const ribs = [-5.39, -3.78, -1.48, 0.48, 2.26];
const widths = [3.1, 2.62, 2.58, 2.64, 2.91];
const heights = [4.56, 4.35, 4.99, 4.52, 4.24];
function arch(bow: number, span: number): V {
  const edge = Math.abs(span);
  const lift = heights[bow]!;
  const flare = bow === 0 || bow === 4;
  const y = lift - (lift - 3.12) * Math.pow(edge, 1.55) + (flare ? 0.62 : 0.15) * Math.pow(edge, 8);
  return [span * widths[bow]!, y, ribs[bow]! + (bow === 0 ? -0.46 : bow === 4 ? 0.28 : 0) * edge ** 4];
}

function vault(mesh: DistrictMesh) {
  for (let i = -8; i < 8; i++) {
    const tint = silk[i < 0 ? -i - 1 : i]!;
    const left = i / 8,
      right = (i + 1) / 8;
    for (const row of ribs.keys()) {
      const a = arch(row, left),
        b = arch(row, right);
      const end = row === 0 || row === 4;
      mesh.beam(a, b, end ? 0.13 : 0.079, end ? bronze : iron);
      if (end) {
        const lip = (point: V): V => [point[0], point[1] - 0.085, point[2] + (row === 0 ? -0.061 : 0.061)];
        mesh.beam(lip(a), lip(b), 0.039, mint, glow);
      }
      if (!row) continue;
      const priorLeft = arch(row - 1, left),
        priorRight = arch(row - 1, right);
      const fold = (one: V, two: V): V => [
        (one[0] + two[0]) * 0.5,
        (one[1] + two[1]) * 0.5 - 0.145,
        (one[2] + two[2]) * 0.5,
      ];
      const foldLeft = fold(a, priorLeft),
        foldRight = fold(b, priorRight);
      mesh.sheet(priorLeft, foldLeft, foldRight, priorRight, tint);
      mesh.sheet(foldLeft, a, b, foldRight, tint);
      if (i % 2 === 0) {
        mesh.beam(priorLeft, foldLeft, 0.036, i % 4 ? bronze : brass);
        mesh.beam(foldLeft, a, 0.036, i % 4 ? bronze : brass);
      }
      if (i === -8 || i === 7) {
        const x = i === -8 ? a : b,
          z = i === -8 ? priorLeft : priorRight;
        const mid = fold(x, z);
        const hem = (point: V, h: number): V => [point[0], point[1] - h, point[2]];
        const tail = hem(mid, 0.29),
          back = hem(x, 0.115),
          front = hem(z, 0.115);
        mesh.sheet(x, mid, tail, back, blue);
        mesh.sheet(mid, z, front, tail, blue);
        mesh.beam(front, tail, 0.046, brass);
        mesh.beam(back, tail, 0.046, brass);
      }
    }
  }
}

// An octagonal cut with a dark edge and a clear shoulder catches light even from the service road.
export function jewel(mesh: DistrictMesh, x: number, y: number, z: number, size: number) {
  const belt = (n: number): V => [
    x + 0.46 * size * Math.cos((n * Math.PI) / 4),
    y + size * 0.062,
    z + size * 0.38 * Math.sin((n * Math.PI) / 4),
  ];
  const top: V = [x, y + size * 0.77, z],
    bottom: V = [x, y - size * 0.79, z];
  const bright = ['#76ede1', '#159eae', '#cdfbe9', '#00bece', '#46c4cb', '#c4ffee', '#55e4dd', '#118c9c'];
  const deep = ['#0d6a83', '#79dfd6', '#2aabbc', '#025571', '#126679', '#42b5be', '#1196a9', '#a4ffea'];
  for (let n = 0; n < 8; n++) {
    const a = belt(n),
      b = belt(n + 1);
    mesh.facet(b, a, top, bright[n]!, glow);
    mesh.facet(a, b, bottom, deep[n]!, glow);
  }
}

const height = 5.2,
  depth = -5.59;

// Like the Court trams, one small rigid mesh follows a loop at 10 samples per second.
// Only the stone turns. Its brass setting stays in the static shadow and rain passes.
export function pendant(mesh: DistrictMesh): Part['track'] {
  jewel(mesh, 0, 0, 0, 1);
  const [x, y, z] = shopPoint(atelierPlot, 0, height, depth);
  return Array.from({ length: 120 }, (_none, index) => {
    const yaw = (2 * Math.PI * index) / 120;
    return [x, y + 0.044 * Math.sin(yaw * 2), z, yaw];
  });
}

function crown(mesh: DistrictMesh) {
  const y = height,
    z = depth;
  const orbit = (i: number, radius: number): V => [
    Math.cos((i * Math.PI) / 12) * radius,
    y + Math.sin((i * Math.PI) / 12) * radius,
    z,
  ];
  for (let i = 0; i < 24; i++) {
    mesh.beam(orbit(i, 0.958), orbit(i + 1, 0.958), 0.116, bronze);
    if (i % 6 !== 2 && i % 6 !== 3) mesh.beam(orbit(i, 1.098), orbit(i + 1, 1.098), 0.038, brass);
    if (i % 3 === 0) mesh.beam(orbit(i, 0.9), orbit(i, 1.14), 0.071, '#ffe498', glow);
  }
  for (const side of sides) mesh.tube([0, y + side * 0.887, z], [0, y + side * 0.988, z], 0.066, brass, metal, 8);
  for (const side of sides) {
    mesh.beam([side * 0.42, 4.37, z], [side * 1.96, 3.71, -5.06], 0.112, bronze);
    mesh.beam([side * 0.85, 4.75, z], [side * 1.33, 4.25, -5.08], 0.081, brass);
    for (let i = 0; i < 3; i++) {
      const root: V = [1.025 * side, 5.31 - 0.19 * i, z];
      const tip: V = [side * (2.67 - i * 0.31), 5.76 - 0.44 * i, z + 0.655];
      const corner: V = [1.21 * side, 5.145 - 0.19 * i, z + 0.09];
      mesh.facet(root, corner, tip, i === 0 ? brass : bronze, metal);
      mesh.beam(root, tip, 0.042, i === 0 ? '#ffe9b4' : brass, i === 0 ? glow : metal);
    }
  }
  mesh.lamp(0, y, z - 0.28, 2.76, mint, 0.96);
}

// A narrow enamel plate hangs below the arch. The service glyph, name and stock type
// come from the same atlas rectangle as the two side signs.
export function canopy(mesh: DistrictMesh) {
  vault(mesh);
  const y = 3.53,
    z = -5.53;
  mesh.box(0, y, z, 4.46, 0.866, 0.16, ink, metal);
  mesh.marketPanel('awning', y, z - 0.087, 4.414, 0.813);
  for (const side of sides) {
    const x = 2.216 * side;
    mesh.beam([side * 1.05, 3.92, z], [side * 1.05, 4.32, -5.39], 0.044, brass);
    mesh.box(0, y + side * 0.429, z, 4.47, 0.052, 0.2, bronze, metal);
    const top: V = [x, y + 0.432, z],
      bottom: V = [x, y - 0.432, z],
      tip: V = [side * 2.73, y, z + 0.07];
    mesh.facet(top, tip, bottom, blue);
    for (const edge of [top, bottom]) mesh.beam(edge, tip, 0.065, bronze);
    jewel(mesh, side * 2.365, y, z - 0.048, 0.222);
    const post: V = [side * 2.08, 2.61, -4.67];
    mesh.beam(post, arch(0, side), 0.104, bronze);
    mesh.beam(post, [side * 1.57, 3.175, z + 0.044], 0.09, brass);
    mesh.beam([side * 2.075, 2.68, -4.59], arch(1, side * 0.75), 0.123, iron);
    mesh.beam([side * 2.075, 2.68, -4.59], [side * 2.075, 4.36, -4.59], 0.115, coal);
    mesh.beam([side * 2.075, 4.36, -4.59], [side * 1.58, 4.555, -4.98], 0.112, bronze);
  }
  mesh.lamp(0, 2.93, -5.04, 3.4, '#ffe2a3', 0.91);
  crown(mesh);
}
