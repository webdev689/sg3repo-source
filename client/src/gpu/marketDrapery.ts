// Stitched panels over the Tailor's original awning. The fabric pulls in
// around two low brass hooks, clear of the fitting sample and the seller.
import type { DistrictMesh } from './districtMesh.ts';
import { brass, glow, metal, sides } from './industrialFrame.ts';
import { finish } from './marketSigns.ts';
import type { V } from './raumPath.ts';

const [plum, damson, rose, honey] = finish.tailor;
const gilded = '#daa169';
const lining = '#ba776a';

function curtain(mesh: DistrictMesh, side: number) {
  const folds = [damson, rose, damson, '#793957', plum, damson];
  const pleat = (index: number, row: number): V => {
    const edge = index / folds.length;
    const distance = [1.213 + 0.777 * edge, 1.668 + 0.313 * edge, 1.747 + 0.24 * edge, 1.473 + 0.501 * edge][row]!;
    return [distance * side, [2.414, 1.634, 1.489, 1.076][row]!, -0.291 - (index % 2 ? 0.122 : 0.046) + 0.033 * row];
  };
  for (let j = 0; j < folds.length; j++) {
    for (const row of [0, 2]) {
      mesh.sheet(pleat(j, row), pleat(j + 1, row), pleat(j + 1, row + 1), pleat(j, row + 1), folds[j]!);
    }
  }
  for (const row of [0, 2]) mesh.beam(pleat(0, row), pleat(0, row + 1), 0.031, gilded);
  mesh.box(1.84 * side, 1.56, -0.292, 0.344, 0.163, 0.253, brass, metal);
  mesh.tube([1.738 * side, 1.552, -0.397], [1.738 * side, 1.552, -0.46], 0.107, plum, metal, 8);
  mesh.tube([1.738 * side, 1.552, -0.458], [1.738 * side, 1.552, -0.484], 0.076, honey, glow, 8);
  mesh.beam([side * 1.692, 1.503, -0.438], [side * 1.586, 1.294, -0.376], 0.022, brass);
  mesh.tube([side * 1.586, 1.296, -0.376], [side * 1.586, 1.196, -0.376], 0.036, gilded);
}

// A curved, striped pavilion stretched over a tall centre post. The gathered
// fabric and hem are continuous between adjacent ribs even in profile.
function pavilion(mesh: DistrictMesh, high: number) {
  const edge = (index: number, near: boolean): V => {
    const x = index * 0.259,
      span = Math.abs(index / 8);
    return [x, high + 0.183 + 0.812 * (1 - span) ** 2 + (near ? 0 : 0.26), near ? -1.143 : 0.55];
  };
  for (let i = -8; i < 8; i++) {
    mesh.sheet(edge(i, true), edge(i, false), edge(i + 1, false), edge(i + 1, true), i % 2 ? damson : rose);
    mesh.beam(edge(i, true), edge(i + 1, true), 0.048, gilded);
    const [x, y, z] = edge(i, true);
    const [end, top] = edge(i + 1, true);
    mesh.sheet([x, y, z], [end, top, z], [end, high + 0.056, z], [x, high + 0.056, z], i % 2 ? plum : damson);
    const drop = high - 1.043 + 0.014 * Math.abs(i + 0.5);
    const hem = high - 0.809;
    const fabric = i % 2 ? '#8e4a63' : damson;
    mesh.sheet([x, hem, z], [end, hem, z], [end - 0.068, drop, z], [x + 0.068, drop, z], fabric);
    mesh.beam([x + 0.068, drop, z], [end - 0.068, drop, z], 0.028, gilded);
    if (i % 2 === 0) mesh.tube([x + 0.13, drop, z], [x + 0.13, drop - 0.081, z], 0.018, brass, metal, 5);
  }
  mesh.box(0, high + 0.087, -1.1, 4.142, 0.088, 0.157, brass, metal);
  mesh.tube([0, high + 0.873, -0.27], [0, high + 1.466, -0.27], 0.04, brass);
  for (const side of sides) {
    mesh.box(1.878 * side, high + 0.079, -0.223, 0.087, 0.619, 1.687, damson);
    mesh.tube([side * 1.943, high - 0.851, -1.17], [side * 1.943, high + 0.354, -1.17], 0.042, gilded);
    mesh.tube([side * 1.943, high + 0.326, -1.17], [side * 1.943, high + 0.441, -1.17], 0.08, brass);
  }
}

function shears(mesh: DistrictMesh, y: number) {
  // Scissors on a lacquered roundel. Each blade narrows towards the tip.
  mesh.tube([0, y, -1.112], [0, y, -1.214], 0.681, gilded, metal, 16);
  mesh.tube([0, y, -1.212], [0, y, -1.236], 0.634, plum, metal, 16);
  for (const side of sides) {
    const z = -1.292;
    const eye = (index: number): V => [
      side * (0.211 + 0.133 * Math.cos((index * Math.PI) / 5)),
      y - 0.273 + 0.146 * Math.sin((index * Math.PI) / 5),
      z,
    ];
    for (let i = 0; i < 10; i++) mesh.beam(eye(i), eye(i + 1), 0.055, honey, glow);
    mesh.beam([side * 0.153, y - 0.148, z], [0, y - 0.013, z], 0.067, honey, glow);
    mesh.sheet(
      [side * 0.016, y - 0.07, z],
      [side * 0.34, y + 0.422, z],
      [side * 0.36, y + 0.414, z],
      [side * 0.141, y - 0.008, z],
      honey,
      glow,
    );
  }
  mesh.tube([0, y - 0.022, -1.282], [0, y - 0.022, -1.364], 0.102, lining, metal, 10);
  mesh.tube([0, y - 0.022, -1.36], [0, y - 0.022, -1.382], 0.055, honey, glow, 8);
}

export function drapery(mesh: DistrictMesh, high: number) {
  pavilion(mesh, high);
  shears(mesh, high + 0.697);
  for (const side of sides) {
    curtain(mesh, side);
    mesh.box(side * 1.913, 1.736, 0.908, 0.083, 1.639, 2.068, plum, 2);
    // Hanging bolts displayed edge-on between the drapes and the back wall.
    for (let j = 0; j < 5; j++) {
      const z = 0.316 + j * 0.334;
      const tint = [lining, rose, '#486473', brass, damson][j]!;
      mesh.tube([side * 1.8, 1.067, z], [side * 1.8, 2.09 + j * 0.057, z], 0.136, tint, 2, 8);
      mesh.tube([side * 1.8, 1.236, z], [side * 1.8, 1.28, z], 0.141, gilded, metal);
    }
    mesh.box(side * 1.775, 1.016, 1.136, 0.329, 0.118, 1.989, damson, metal);
    mesh.lamp(side * 1.501, 2.05, 0.65, 2.345, side < 0 ? '#fea774' : '#ff8b96', 0.79);
  }
  mesh.tube([-1.996, 2.44, -0.379], [1.996, 2.44, -0.379], 0.045, brass);
}
