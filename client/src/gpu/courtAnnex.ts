// In north-deck coordinates the water lies along +Z. The same grade supplies
// walking height, sprite feet, downward travel, camera and rails on both wings.
import type { DistrictMesh } from './districtMesh.ts';
import { coal, iron, steel, glow, metal, amber, frost, brass, sides, slate, solid } from './industrialFrame.ts';

export const tribute = ['SOL COURT', 'WE REMEMBER', 'THE FALLEN'];
// World metres. The north mesh reverses Z, but the guide and prompts use world coordinates.
export const departures = { x: 3, y: 1.93, z: 7.5, width: 4.4, height: 2.1, depth: 0.4 };
const rise = 2.45;
const landing = 9.5;
const slopeLength = 8.5;
const wood = '#795649',
  cream = '#ffe5ac',
  oxide = '#8c4934';
export const courtHeight = (x: number, z: number) =>
  z < -73.5 ? Math.max(0, Math.min(1, (Math.abs(x) - landing) / slopeLength)) * rise : 0;

// The caster pivots around the boot. Use the same elevation as the eye and
// the rendered feet on both ramps and balconies.
export const COURT_GRADE = /* wgsl */ `
fn deckHeight(p:vec3f)->f32{
 return select(0.,saturate((abs(p.x)-${landing})/${slopeLength})*${rise},p.z< -73.5);
}
`;

export function onWing(x: number, z: number) {
  const a = Math.abs(x);
  return a >= 9.5 && a <= 25.5 && (a < 18.45 ? z >= -78 && z <= -75.5 : z >= -82.65 && z <= -74.15);
}

export interface Seat {
  x: number;
  z: number;
  yaw: number;
}
export const courtSeats: Seat[] = [
  ...sides.flatMap((side) => sides.map((end) => ({ x: side * 21.02, z: end * 13.56, yaw: (-side * Math.PI) / 2 }))),
  ...sides.flatMap((side) =>
    [20.1, 23.42].flatMap((x) => [-0.47, 0.47].map((offsetX) => ({ x: side * x + offsetX, z: -80.13, yaw: 0 }))),
  ),
];

// Shared positions stay on clear pavement in front of the bench. The native
// seated pose pivots at the hip, so both eyes and body belong over the slats.
export function seatedAt({ x, z, yaw }: Seat) {
  return { x: x - Math.sin(yaw) * 0.8, z: z + Math.cos(yaw) * 0.8 };
}

export function standFrom(seat: Seat) {
  return { x: seat.x + Math.sin(seat.yaw) * 0.28, z: seat.z - Math.cos(seat.yaw) * 0.28 };
}

function seats(mesh: DistrictMesh, x: number) {
  const z = 79.25;
  mesh.block(x, z, 2.38, 0.72);
  for (const side of sides) {
    mesh.box(x + side * 0.9, rise + 0.23, z, 0.17, 0.46, 0.69, coal);
    mesh.box(x + side * 1.05, rise + 0.58, z - 0.29, 0.07, 0.85, 0.1, steel, metal);
    mesh.box(x + side * 1.05, rise + 0.68, z, 0.1, 0.07, 0.69, brass, metal);
  }
  for (let i = 0; i < 4; i++) {
    mesh.box(x, rise + 0.43, z - 0.216 + i * 0.15, 2.28, 0.076, 0.14, wood, 2);
    mesh.box(x, rise + 0.57 + i * 0.125, z - 0.28 - i * 0.017, 2.28, 0.109, 0.066, wood, 2);
  }
}

function mess(mesh: DistrictMesh) {
  // A working galley and a sheltered common table leave a through lane along the windows.
  const x = -21.85;
  mesh.box(x, rise + 3.5, 78.25, 8.62, 0.26, 9.85, iron, metal);
  mesh.box(x, rise + 3.25, 78.18, 8.39, 0.26, 9.67, slate, metal);
  for (const z of [74, 77.96, 82.66]) {
    mesh.box(x, rise + 3, z, 8.2, 0.26, 0.24, coal);
    for (const side of sides) {
      const end = x + side * 3.95;
      if (z !== 77.96 || side < 0) {
        mesh.box(end, rise + 1.55, z, 0.24, 3.1, 0.25, iron, metal);
        mesh.beam([end, rise + 2.24, z], [end - side * 0.95, rise + 3.1, z], 0.13, steel);
        mesh.box(end, rise + 0.42, z, 0.36, 0.84, 0.34, oxide, metal);
      }
    }
    for (const offsetX of [-2, 2]) {
      mesh.box(x + offsetX, rise + 2.87, z, 2.1, 0.12, 0.35, coal);
      mesh.box(x + offsetX, rise + 2.79, z, 1.87, 0.05, 0.19, cream, glow);
      mesh.lamp(x + offsetX, rise + 2.64, z, 4.55, cream, 1.03);
    }
  }
  mesh.box(x, rise + 1.5, 73.87, 8.05, 3, 0.2, iron);
  mesh.box(-25.86, rise + 1.46, 76.4, 0.22, 2.92, 5.08, slate, metal);
  mesh.box(x, rise + 0.55, 74.54, 6.84, 1.05, 1.22, oxide, 2);
  mesh.block(x, 74.54, 6.84, 1.22);
  mesh.box(x, rise + 1.11, 74.54, 7.02, 0.1, 1.3, steel, metal);
  mesh.box(x, rise + 2.41, 74.42, 6.94, 0.19, 0.96, coal, metal);
  mesh.box(x, rise + 2.29, 74.73, 6.5, 0.04, 0.09, cream, glow);
  mesh.box(x, rise + 1.7, 74.02, 2.86, 0.98, 0.13, coal);
  mesh.sign(x, rise + 1.77, 74.096, 2.37, 0.31, 'WATCH MESS', cream, true);
  for (let i = 0; i < 4; i++) {
    const postX = x - 2.88 + i * 0.55;
    mesh.tube([postX, rise + 1.16, 74.6], [postX, rise + 1.73, 74.6], 0.196, steel, metal);
    mesh.tube([postX, rise + 1.73, 74.6], [postX, rise + 1.8, 74.6], 0.214, coal, metal);
    mesh.box(postX, rise + 1.49, 74.79, 0.13, 0.09, 0.08, amber, glow);
    for (let n = 0; n < 3 + i; n++)
      mesh.tube(
        [x + 1.21 + i * 0.47, rise + 1.16 + n * 0.04, 74.63],
        [x + 1.21 + i * 0.47, rise + 1.19 + n * 0.04, 74.63],
        0.2,
        cream,
      );
  }
  for (const tableX of [-20.1, -23.42]) {
    mesh.block(tableX, 81.28, 2.14, 0.76);
    for (const side of sides) mesh.box(tableX + side * 0.72, rise + 0.39, 81.28, 0.12, 0.78, 0.48, iron, metal);
    mesh.box(tableX, rise + 0.82, 81.28, 2.14, 0.12, 0.76, wood, 2);
    for (const side of sides) {
      const slatX = tableX + side * 0.48;
      mesh.box(slatX, rise + 0.894, 81.28, 0.66, 0.022, 0.42, steel, metal);
      mesh.tube([slatX, rise + 0.91, 81.28], [slatX, rise + 0.96, 81.28], 0.167, cream);
      mesh.tube([slatX + 0.24, rise + 0.91, 81.32], [slatX + 0.24, rise + 1.06, 81.32], 0.065, oxide);
    }
  }
}

export function courtAnnex(mesh: DistrictMesh) {
  for (const side of sides) {
    const tone = side < 0 ? amber : frost;
    const y = rise;
    const a = side * 9.5,
      b = side * 18;
    for (let i = 0; i < 17; i++) {
      const edgeStart = a + i * side * 0.5,
        edgeEnd = edgeStart + side * 0.5;
      const height = (i * y) / 17,
        next = ((i + 1) * y) / 17;
      const near = side > 0 ? 75 : 78.5,
        far = side > 0 ? 78.5 : 75;
      mesh.sheet(
        [edgeStart, height, near],
        [edgeStart, height, far],
        [edgeEnd, next, far],
        [edgeEnd, next, near],
        i % 2 ? steel : '#60616a',
      );
      mesh.box((edgeStart + edgeEnd) / 2, height - 0.17, 76.75, 0.509, 0.34, 3.52, iron, metal);
      for (const z of [75.37, 78.13])
        mesh.beam(
          [edgeStart, height + 0.024, z],
          [edgeEnd, next + 0.024, z],
          0.067,
          i % 4 ? brass : tone,
          i % 4 ? metal : glow,
        );
    }
    for (const z of [75, 78.5]) {
      for (const h of [-0.33, 0.36, 1.04])
        mesh.beam([a, h, z], [b, y + h, z], h < 0 ? 0.35 : 0.094, h === 1.04 ? brass : steel);
      for (let i = 0; i <= 5; i++) {
        const x = a + ((b - a) * i) / 5;
        mesh.box(x, (i * y) / 5 + 0.51, z, 0.13, 1.05, 0.14, iron, metal);
      }
    }
    mesh.box(22 * side, y - 0.38, 78.4, 8.07, 0.74, 9.6, coal, metal);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 5; j++)
        mesh.box(
          (19 + 2 * i) * side,
          y - 0.021,
          74.56 + j * 1.92,
          1.985,
          0.05,
          1.901,
          (i + j) % 2 ? '#646371' : '#555561',
          2,
        );
    for (const x of [19.2, 24.78]) {
      for (const z of [74.87, 81.38]) {
        mesh.tube([x * side, -15, z], [x * side, y - 0.66, z], 0.36, iron);
        mesh.beam([x * side, -1.42, z], [x * side + (x > 22 ? -1 : 1) * 1.74 * side, y - 0.4, z], 0.26, steel);
      }
    }
    for (const z of [73.8, 83.12]) {
      for (const h of [0.15, 0.55, 1.05])
        mesh.box(side * 22, rise + h, z, 8, 0.081, 0.098, h > 1 ? brass : steel, metal);
      for (let i = 0; i < 6; i++) mesh.box(side * (18 + 1.6 * i), y + 0.52, z, 0.14, 1.07, 0.14, iron, metal);
    }
    for (const [x, start, end] of [
      [26, 73.8, 83.1],
      [18, 73.8, 75],
      [18, 78.5, 83.1],
    ] as const) {
      for (const h of [0.15, 0.55, 1.05])
        mesh.box(x * side, y + h, (start + end) / 2, 0.096, 0.09, end - start, steel, metal);
      for (let z = start; z < end; z += 1.5) mesh.box(x * side, y + 0.52, z, 0.14, 1.07, 0.14, iron, metal);
    }
    for (const x of [20.1, 23.42]) seats(mesh, x * side);
    // Leave the original observer's route between the sign and the ramp.
    const sign = side * 5.08;
    mesh.box(sign, 1.03, 78.53, 3.18, 0.68, 0.15, coal, metal);
    mesh.block(sign, 78.53, 3.18, 0.15);
    mesh.sign(sign, 1.06, 78.436, 2.71, 0.31, side < 0 ? 'WATCH MESS' : 'EAST GALLERY', tone);
    for (const side of sides) mesh.box(sign + side * 1.25, 0.37, 78.53, 0.09, 0.74, 0.105, steel, metal);
    mesh.lamp(side * 9.5, 0.8, 75, 4, tone, 0.82);
  }
  mess(mesh);
  // Seat the plinth through the outer step down to pavement. The lower edge
  // of each upright and the back of each bronze strip overlap their support.
  solid(mesh, 0, -2.93, 2.56, 0.38, 0.4, iron);
  mesh.box(0, 0.87, -2.93, 2.42, 1.01, 0.15, coal, metal);
  for (const side of sides) mesh.box(side * 1.17, 0.88, -3.03, 0.062, 1.03, 0.08, brass, metal);
  for (let i = 0; i < 3; i++) {
    const y = 1.18 - i * 0.295;
    mesh.box(0, y, -3.02, 2.27, 0.27, 0.04, '#705143', metal);
    mesh.sign(0, y, -3.05, 2.11, 0.204, 'REMEMBRANCE 0' + i, cream);
  }

  // Both faces serve the central walk. Keep the gardener's crossing and
  // the view from Arrivals to the memorial clear of the freestanding board.
  const { x, y, z, width, height, depth } = departures;
  solid(mesh, x, -z, width, 0.24, depth, iron);
  mesh.box(x, y, -z, width, height, 0.24, iron, metal);
  for (const side of sides) {
    mesh.box(x + side * (width / 2 - 0.18), 1.6, -z, 0.16, 2.84, 0.36, brass, metal);
    mesh.box(x, y, -z + side * 0.13, width - 0.52, height - 0.24, 0.04, coal);
    mesh.sign(x, y + 0.56, -z + side * 0.16, 3.46, 0.52, 'DEPARTURES', cream, side > 0);
    for (let i = 0; i < 3; i++) {
      const row = y + 0.06 - i * 0.32;
      mesh.box(x + side * 1.67, row, -z + side * 0.16, 0.14, 0.14, 0.03, frost, glow);
      mesh.box(x, row, -z + side * 0.16, 2.78 - i * 0.32, 0.09, 0.03, steel, metal);
    }
  }
  mesh.lamp(x, 3.3, -z, 4, frost, 0.62);
}
