import type { Placement } from '../../../shared/union/types.ts';
import type { DistrictMesh } from './districtMesh.ts';
import type { V } from './raumPath.ts';

type Point = (x: number, y: number, z: number) => V;
const steel = '#343548',
  oak = '#7c4230',
  cream = '#ffca85',
  gold = '#cf8b4f',
  dark = '#231e2b',
  iron = '#553734';
const sides = [-1, 1];

/** A folded blade catches the warm light on one face and the cool reflected light on the other. */
export function fern(mesh: DistrictMesh, placePoint: Point, size: number, seed: number) {
  const point = (x: number, y: number, z: number) => placePoint(x * size, y * size, z * size);
  for (let i = 0; i < 22; i++) {
    const angle = seed + i * 2.4,
      x = Math.cos(angle),
      z = Math.sin(angle),
      rise = (i % 7) / 6,
      radius = 0.84 - 0.55 * rise,
      h = 0.52 + 0.94 * rise,
      w = 0.075 + 0.048 * Math.cos(angle * 3.2) ** 2;
    const blade = (length: number, y: number, b: number) => point(x * length - z * b, y, z * length + x * b);
    const root = blade(0.085, 0, 0),
      base = blade(0.18 * radius, 0.31 * h, 0),
      left = blade(0.46 * radius, 0.69 * h, w),
      right = blade(0.46 * radius, 0.69 * h, -w),
      ridge = blade(0.58 * radius, 0.78 * h, 0),
      tip = blade(radius, h - 0.53 * (1 - rise), 0.045);
    const a = ['#367060', '#408552', '#568c48', '#277061'][i % 4]!,
      b = ['#609459', '#84a952', '#93b459', '#5a9c7d'][i % 4]!;
    mesh.sheet(root, left, ridge, base, a);
    mesh.sheet(root, base, ridge, right, b);
    mesh.sheet(left, tip, right, ridge, b);
  }
}

/** Fluted brass collars around a warm glass diffuser. */
export function lantern(mesh: DistrictMesh, placePoint: Point, radius: number, height: number) {
  const tier = (y: number, h: number, width: number, color: string, mat = 6) =>
    mesh.tube(placePoint(0, y * height, 0), placePoint(0, (y + h) * height, 0), width * radius, color, mat, 12);
  tier(0, 0.095, 0.91, iron);
  tier(0.095, 0.73, 0.82, cream, 11);
  tier(0.82, 0.095, 1, dark);
  tier(0.915, 0.085, 0.72, gold);
  tier(0.183, 0.026, 0.859, gold);
  for (let i = 0; i < 6; i++) {
    const x = 0.815 * radius * Math.cos((Math.PI * i) / 3),
      z = 0.815 * radius * Math.sin((Math.PI * i) / 3);
    mesh.beam(placePoint(x, 0.08 * height, z), placePoint(x, 0.84 * height, z), 0.066 * radius, iron);
  }
}

const spine = ['#ac5542', '#755761', '#25636d', '#805334', '#976b47', '#356165', '#a94636', '#d8965c'];
export function volumes(mesh: DistrictMesh, placePoint: Point, yaw: number, count: number, seed: number) {
  for (let i = 0; i < count; i++) {
    const h = 0.255 + 0.033 * ((seed * 3 + i * 5) % 6);
    const x = (i - (count - 1) / 2) * 0.105;
    mesh.box(...placePoint(x, h * 0.5, 0), 0.097, h, 0.24, spine[(i + seed * 3) % spine.length]!, 2, yaw);
    mesh.box(...placePoint(x, h * 0.78, -0.122), 0.073, 0.024, 0.009, gold, 2, yaw);
  }
}

export function library(mesh: DistrictMesh, side: number, paint: string) {
  const yaw = (Math.PI / 2) * side;
  const point = (x: number, y: number, z: number): V => [side * (14.66 + z), y, -7.54 - side * x];
  const box = (x: number, y: number, z: number, w: number, h: number, length: number, color: string, mat = 2) =>
    mesh.box(...point(x, y, z), w, h, length, color, mat, yaw);
  mesh.block(side * 14.7, -7.54, 1, 4.1);
  box(0, 1.79, 0.2, 4.1, 3.58, 0.51, dark);
  box(0, 0.4, -0.15, 4.05, 0.78, 0.56, oak);
  for (let i = -2; i <= 2; i++) {
    box(i * 0.81, 0.42, -0.445, 0.78, 0.64, 0.047, iron);
    box(i * 0.81, 0.58, -0.481, 0.36, 0.044, 0.049, gold, 6);
    box(i, 2.16, -0.133, 0.076, 2.8, 0.49, oak);
    if (i === 2) break;
    for (let row = 0; row < 5; row++) {
      const y = 0.815 + 0.527 * row,
        index = i + row * 3 + 2,
        col = i + 0.5;
      if (index % 3 === 2) {
        box(col, y + 0.179, -0.17, 0.71, 0.32, 0.29, index % 2 ? steel : paint);
        box(col, y + 0.18, -0.33, 0.27, 0.084, 0.031, gold);
      } else volumes(mesh, (x, h, z) => point(x + col - 0.104, h + y + 0.034, z - 0.205), yaw, 6, index);
    }
  }
  for (let i = 0; i <= 5; i++) {
    box(0, 0.815 + i * 0.527, -0.19, 4, 0.063, 0.416, oak);
    if (i === 5) box(0, 3.39, -0.41, 3.96, 0.036, 0.063, cream, 11);
  }
  box(0, 3.578, -0.088, 4.18, 0.16, 0.815, iron);
  box(0, 3.67, -0.088, 4.18, 0.043, 0.79, gold);
  for (const edge of sides) {
    const x = 1.47 * edge;
    mesh.tube(point(x, 3.69, 0), point(x, 4, 0), 0.255, oak);
    fern(mesh, (acrossX, y, z) => point(x + acrossX, 4 + y, z), 0.635, side + edge);
  }
}

// The fittings mask follows each placed item's world transform. Bake ambient
// contact only into the floor vertices, without a shadow texture or frame pass.
const footprint: Record<Placement['kind'], [number, number]> = {
  sofa: [1.29, 0.84],
  bench: [1.25, 0.68],
  table: [1.21, 0.81],
  plant: [0.72, 0.72],
  banner: [1.03, 0.41],
  trophy: [0.78, 0.78],
  partition: [1.3, 0.53],
  rug: [0, 0],
  shelf: [1.21, 0.68],
  lamp: [0.58, 0.58],
};
export function contact(vertices: Float32Array, props: Placement[]) {
  const grid = new Map<number, Placement>();
  const key = (x: number, z: number) => x + z * 24;
  for (const prop of props) if (prop.kind !== 'rug') grid.set(key(prop.x, prop.z), prop);
  for (let i = 0; i < vertices.length; i += 12) {
    if (vertices[i + 4]! < 0.99) continue;
    const x = vertices[i]!,
      z = vertices[i + 2]!,
      acrossX = Math.round(x / 2),
      alongZ = Math.round(z / 2);
    let occlusion = Math.max(0, 0.47 * (Math.abs(x) - 14.26), 0.45 * (Math.abs(z) - 11.04));
    for (let a = acrossX - 1; a <= acrossX + 1; a++)
      for (let b = alongZ - 1; b <= alongZ + 1; b++) {
        const prop = grid.get(key(a, b));
        if (!prop) continue;
        const [w, length] = footprint[prop.kind];
        const odd = prop.turn % 2;
        const across = (x - 2 * a) / (odd ? length : w),
          along = (z - 2 * b) / (odd ? w : length);
        occlusion = Math.max(occlusion, 0.65 * (1 - across ** 4 - along ** 4));
      }
    const attenuation = 1 - Math.min(0.75, occlusion);
    vertices[i + 6] = vertices[i + 6]! * attenuation;
    vertices[i + 7] = vertices[i + 7]! * attenuation;
    vertices[i + 8] = vertices[i + 8]! * attenuation;
  }
}
