import type { DistrictMesh } from './districtMesh.ts';

import {
  sides,
  metal,
  glow,
  steel,
  hot,
  ink,
  slate,
  cobalt,
  brass,
  frost,
  solid,
  perimeter,
} from './industrialFrame.ts';

// Cylinders are mounted on squared service plinths. Cap bands, a narrow sight
// gauge and the bonnet at the top read at different distances down the pier.
function still(mesh: DistrictMesh, x: number, z: number, radius: number, h: number, paint: string) {
  const band = (y: number, height: number, width: number, color: string, material = metal) =>
    mesh.tube([x, y, z], [x, y + height, z], radius * width, color, material, 12);
  solid(mesh, x, z, 2.12 * radius, 0.82, 2.12 * radius, slate);
  band(0.78, h - 0.78, 1, paint, 1);
  band(0.81, 0.3, 1.04, ink);
  band(h - 0.25, 0.36, 1.045, ink);
  band(h + 0.11, 0.32, 0.84, slate);
  band(h + 0.43, 0.31, 0.56, steel);
  band(h + 0.74, 1.21, 0.22, slate);
  band(h + 1.95, 0.16, 0.24, frost, glow);
  band(h - 1.32, 0.29, 1.012, brass);
  band(h * 0.52, 0.21, 1.03, slate);
  mesh.box(x, h * 0.49, z - radius, 0.34, h * 0.65, 0.2, ink, metal);
  mesh.box(x, h * 0.45, z - radius - 0.11, 0.093, h * 0.55, 0.06, frost, glow);
  for (let i = 1; i <= 6; i++) mesh.box(x + 0.29, h * 0.16 + i * 0.09 * h, z - radius, 0.27, 0.071, 0.15, steel, metal);
}

function handwheel(mesh: DistrictMesh, x: number, y: number, z: number) {
  mesh.tube([x, y, z], [x, y, z + 0.34], 0.087, steel, metal, 8);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const next = angle + Math.PI / 4;
    const a: [number, number, number] = [x + 0.33 * Math.cos(angle), y + 0.33 * Math.sin(angle), z];
    const b: [number, number, number] = [x + 0.33 * Math.cos(next), y + 0.33 * Math.sin(next), z];
    mesh.beam(a, b, 0.072, brass, metal);
    if (i % 2 === 0) mesh.beam([x, y, z], a, 0.05, brass, metal);
  }
}

// One hanging lead per pump. A chain of short segments keeps the low point
// visibly off the ground, then the line rises to the coupling on the cabinet.
function pump(mesh: DistrictMesh, side: number, z: number) {
  const x = side * 4.46;
  solid(mesh, x, z, 2.48, 0.29, 1.6, slate);
  mesh.box(x, 0.26, z, 2.52, 0.12, 1.62, brass);
  for (let i = -2; i <= 2; i++) {
    const stripe = x + i * 0.39;
    mesh.beam([stripe - 0.09, 0.204, z - 0.807], [stripe + 0.09, 0.31, z - 0.807], 0.081, ink, metal);
  }
  mesh.box(x, 0.85, z, 0.86, 1.19, 0.83, cobalt);
  mesh.box(x, 1.86, z, 1.12, 1, 0.86, ink);
  mesh.box(x, 1.86, z - 0.44, 0.87, 0.69, 0.04, slate);
  mesh.sign(x, 1.97, z - 0.48, 0.71, 0.22, 'FUEL', frost);
  mesh.box(x, 1.69, z - 0.475, 0.73, 0.054, 0.035, brass, glow);
  mesh.box(x, 2.38, z, 1.2, 0.16, 0.9, brass);
  const line: [number, number, number][] = [
    [x - 0.44 * side, 1.98, z],
    [x - 0.94 * side, 2.02, z],
    [x - 1.12 * side, 1.64, z],
    [x - 1.07 * side, 0.81, z],
    [x - 0.89 * side, 0.53, z],
    [x - 0.67 * side, 0.63, z],
    [x - 0.61 * side, 1.21, z],
    [x - 0.39 * side, 1.21, z],
  ];
  for (let i = 1; i < line.length; i++)
    mesh.tube(line[i - 1]!, line[i]!, 0.077, i === line.length - 1 ? brass : ink, metal, 6);
  const riser = x + 0.86 * side;
  mesh.tube([riser, 0.22, z], [riser, 6.42, z], 0.18, cobalt, metal, 8);
  mesh.tube([riser, 1.08, z], [riser, 1.65, z], 0.24, slate, metal, 8);
  mesh.tube([riser, 6.34, z], [riser, 6.7, z], 0.31, brass, metal, 8);
  handwheel(mesh, riser, 1.4, z - 0.34);
  // Armoured gauge with a transparent strip in front of the riser.
  mesh.tube([riser, 2.28, z - 0.22], [riser, 5.96, z - 0.22], 0.099, frost, 52, 6);
  for (let i = 0; i < 8; i++) mesh.box(riser, 2.34 + i * 0.49, z - 0.34, i % 2 ? 0.16 : 0.32, 0.039, 0.053, brass, 6);
}

// Alternating berths. Split canvas stripes and diagonal outriggers frame
// a recessed counter, stocked with drums and stacks of boxed fittings.
function shed(mesh: DistrictMesh, side: number, z: number, paint: string) {
  // Double-sided quay stalls. The walk overlooks the loading hatches
  // through the back of each counter and the lit pipe racks beyond.
  solid(mesh, 9.48 * side, z, 2.7, 0.94, 7.84, slate);
  mesh.box(9.48 * side, 0.98, z, 2.75, 0.09, 7.84, steel, metal);
  mesh.box(9.48 * side, 5.25, z, 2.7, 2.7, 7.84, slate);
  for (const end of [-3.68, 3.68]) {
    mesh.box(9.48 * side, 2.46, z + end, 2.7, 3.22, 0.32, ink);
    mesh.box(10.85 * side, 2.46, z + end, 0.12, 3.28, 0.12, brass, metal);
  }
  mesh.box(10.82 * side, 4.04, z, 0.21, 0.12, 6.52, frost, glow);
  mesh.box(8.13 * side, 4.23, z, 0.22, 0.79, 7.18, ink);
  mesh.box(8.04 * side, 3.96, z, 0.19, 0.31, 6.52, frost, glow);
  mesh.box(8.04 * side, 5.42, z, 0.34, 1.64, 7.5, paint);
  mesh.box(8.67 * side, 6.67, z, 4.03, 0.38, 8, ink);
  solid(mesh, 6.8 * side, z, 2.94, 0.98, 6.87, ink);
  mesh.box(6.8 * side, 1, z, 3.14, 0.12, 6.97, steel, metal);
  for (const offset of sides) {
    const end = z + 3.41 * offset;
    mesh.box(5.38 * side, 1.92, end, 0.18, 3.84, 0.18, steel, metal);
    mesh.beam([5.38 * side, 2.63, end], [6.62 * side, 3.88, end], 0.14, brass, metal);
    mesh.beam([4.76 * side, 3.74, end], [8.28 * side, 5.92, end], 0.095, ink, metal);
    mesh.box(6.65 * side, 4.79, end, 0.21, 0.94, 0.21, steel, metal);
  }
  for (let i = -3; i <= 3; i++) {
    const bay = z + i * 1.03;
    const cloth = i % 2 ? paint : '#a7b7b8';
    mesh.box(6.39 * side, 3.76, bay, 3.88, 0.13, 1.03, cloth);
    mesh.box(4.51 * side, 3.57, bay, 0.12, 0.31, 1.03, cloth);
  }
  mesh.box(4.95 * side, 3.65, z, 0.32, 0.12, 6.79, frost, glow);
  mesh.box(5.3 * side, 0.55, z, 0.1, 0.59, 6.02, paint);
  // Pier manifests sit under the awning, visible from the main aisle.
  mesh.box(5.29 * side, 2.91, z, 0.19, 0.88, 2.6, ink);
  for (const offset of sides) mesh.box(5.29 * side, 3.49, z + offset * 1.05, 0.08, 0.47, 0.15, brass, metal);
  for (let row = 0; row < 3; row++) {
    const y = 2.69 + row * 0.216;
    mesh.box(5.18 * side, y, z - 0.99, 0.07, 0.103, 0.21, row === 0 ? brass : frost, glow);
    mesh.box(5.18 * side, y, z - 0.58, 0.07, 0.067, 0.43, steel, metal);
    mesh.box(5.18 * side, y, z + 0.17, 0.07, 0.067, 0.81, steel, metal);
    mesh.box(5.18 * side, y, z + 0.91, 0.07, 0.067, 0.32, row === 1 ? brass : steel);
  }
  for (let i = 0; i < 3; i++) {
    const bay = z - 2.61 + i * 0.79;
    const height = i === 1 ? 1.69 : 2.04;
    mesh.tube([6 * side, 1.06, bay], [6 * side, height, bay], 0.325, cobalt, metal, 8);
    mesh.tube([6 * side, height - 0.24, bay], [6 * side, height - 0.12, bay], 0.336, brass, metal, 8);
    mesh.box(6 * side, height + 0.054, bay, 0.33, 0.11, 0.27, steel, metal);
    mesh.box(5.69 * side, 1.32, bay, 0.075, 0.19, 0.21, brass);
    mesh.box(6.04 * side, 1.28, z + 1.66 + 0.63 * i, 1.17, 0.47, 0.61, paint);
    mesh.box(6.04 * side, 1.3, z + 1.66 + 0.63 * i, 1.2, 0.51, 0.12, slate, metal);
  }
  mesh.box(5.86 * side, 1.29, z, 0.65, 0.46, 0.87, ink);
  mesh.box(5.52 * side, 1.32, z, 0.04, 0.23, 0.62, frost, glow);
  mesh.lamp(side * 5.03, 3.1, z, 5, frost, 0.92);
}

// A mechanical model of Jupiter hangs from the market scales. The offset
// brass race holds the four moons clear of the walk beneath the globe.
function orrery(mesh: DistrictMesh, x: number, y: number, z: number) {
  const belts = ['#aa6555', '#d3986b', '#e5b078', '#b45938', '#ffe6af', '#af5533', '#f3bf91', '#c27d4e', '#ffcf7c'];
  for (let i = 0; i < belts.length; i++) {
    const offset = (i - 4) * 0.213;
    const radius = Math.sqrt(1 - offset * offset);
    mesh.tube([x, y + offset - 0.107, z], [x, y + offset + 0.107, z], radius, belts[i]!, i === 4 ? glow : metal, 16);
  }
  mesh.tube([x - 0.91, y - 0.17, z - 0.21], [x - 1.004, y - 0.17, z - 0.24], 0.17, '#a53629', metal, 10);
  mesh.tube([x, y + 0.94, z], [x, 5.75, z], 0.078, brass, metal, 8);
  const point = (i: number): [number, number, number] => {
    const phase = (i * Math.PI) / 10;
    return [x + 1.74 * Math.cos(phase), y + 0.54 * Math.sin(phase), z + 1.63 * Math.sin(phase)];
  };
  for (let i = 0; i < 20; i++) {
    const a = point(i);
    mesh.beam(a, point(i + 1), 0.065, brass, metal);
    if (i % 5 === 0) mesh.beam([x, y, z], a, 0.036, ink, metal);
    if (i % 5 === 3) {
      const radius = i === 8 ? 0.225 : 0.145;
      mesh.tube(
        [a[0], a[1] - radius * 0.73, a[2]],
        [a[0], a[1] + radius * 0.73, a[2]],
        radius,
        i === 3 ? brass : frost,
        glow,
        8,
      );
    }
  }
}

function weighHouse(mesh: DistrictMesh) {
  const z = 21.79;
  // A through passage runs between the cargo platform and the copper
  // weighbridge. The open ends allow a return to the street either way.
  mesh.box(7.29, 5.79, z, 6.99, 0.27, 8.98, ink, metal);
  mesh.box(7.29, 5.59, z, 6.86, 0.18, 8.84, cobalt);
  mesh.box(3.83, 5.84, z, 0.13, 0.19, 8.72, brass, metal);
  for (const side of sides) {
    const end = z + side * 4.34;
    solid(mesh, 4.26, end, 0.59, 0.72, 0.68, slate);
    mesh.box(4.26, 3.06, end, 0.26, 5.16, 0.28, brass, metal);
    mesh.box(4.26, 2.77, end, 0.12, 3.33, 0.31, ink);
    mesh.beam([4.26, 4.26, end], [6.1, 5.68, end], 0.19, brass, metal);
    mesh.beam([4.26, 4.26, end], [4.26, 5.63, end - side * 1.43], 0.17, cobalt, metal);
    mesh.box(7.24, 5.43, end, 5.35, 0.14, 0.22, frost, glow);
    mesh.box(7.01, 0.026, end, 4.66, 0.021, 0.139, brass, metal);
    for (let i = 0; i < 4; i++) {
      mesh.box(6.92, 0.028, end - side * (0.57 + 0.27 * i), 1.82, 0.02, 0.092, steel, metal);
    }
    solid(mesh, 9.67, z + 3 * side, 2.12, 1.13, 2.06, slate);
    for (let i = 0; i < 3; i++) {
      const h = i === 0 ? 1.2 : 0.85;
      const row = z + 3 * side + (i - 1) * 0.6;
      mesh.tube([9.17, 1.13, row], [9.17, 1.13 + h, row], 0.27, cobalt, metal, 8);
      mesh.tube([9.17, 0.92 + h, row], [9.17, 1.06 + h, row], 0.29, brass, metal, 8);
      mesh.box(9.17, 1.21 + h, row, 0.12, 0.16, 0.26, steel, metal);
    }
    mesh.box(9.63, 3.78, z + side * 3.19, 2.44, 0.27, 1.99, cobalt);
    mesh.box(9.46, 3.61, z + side * 3.19, 2.08, 0.07, 1.33, frost, glow);
  }
  mesh.box(5.52, 4.84, z - 4.59, 3.43, 0.9, 0.29, ink);
  for (const x of [4.09, 6.96]) mesh.beam([x, 5.74, z - 4.15], [x, 5.17, z - 4.59], 0.115, steel, metal);
  mesh.sign(5.52, 4.84, z - 4.77, 3.05, 0.63, 'SCALES', frost);
  mesh.box(5.52, 4.41, z - 4.59, 3.49, 0.09, 0.31, brass, metal);
  // A recessed pointer and tick marks remain visible from the side aisle.
  solid(mesh, 9.54, z, 2.18, 0.39, 3.69, cobalt);
  mesh.box(9.54, 0.47, z, 2.23, 0.17, 3.71, steel, metal);
  mesh.box(10.39, 2.87, z, 0.44, 5.38, 3.92, ink);
  mesh.box(9.3, 1.11, z, 1.44, 1.1, 2.38, '#975834');
  mesh.box(8.53, 1.11, z, 0.12, 0.67, 1.1, ink);
  for (let i = 0; i < 7; i++) {
    mesh.box(8.46, 1.11, z + 0.13 * (i - 3), 0.032, i % 3 ? 0.33 : 0.47, i % 2 ? 0.042 : 0.078, steel, metal);
  }
  for (let i = -2; i <= 2; i++) {
    mesh.box(8.44, 0.21, z + i * 0.67, 0.09, 0.087, 0.43, frost, glow);
  }
  for (const side of sides) {
    mesh.box(9.3, 1.11, z + side * 0.85, 1.49, 1.15, 0.16, brass, metal);
    mesh.box(10.03, 2.98, z + side * 1.69, 0.19, 4.68, 0.08, cobalt);
    mesh.box(9.91, 3.07, z + side * 1.69, 0.07, 1.24, 0.069, frost, glow);
  }
  mesh.tube([10.27, 3.51, z], [10.01, 3.51, z], 1.39, brass, metal, 16);
  mesh.tube([10.01, 3.51, z], [9.97, 3.51, z], 1.23, slate, 1, 16);
  for (let i = -5; i <= 5; i++) {
    const angle = i * 0.34;
    const span = Math.sin(angle);
    const rise = Math.cos(angle);
    mesh.beam(
      [9.94, 3.51 + rise * 0.96, z + span * 0.96],
      [9.94, 3.51 + rise * 1.19, z + span * 1.19],
      0.055,
      i > 3 ? hot : frost,
      glow,
    );
  }
  mesh.beam([9.86, 3.51, z], [9.86, 4.13, z + 0.81], 0.08, brass, glow);
  mesh.tube([10.03, 3.51, z], [9.8, 3.51, z], 0.21, steel, metal, 8);
  orrery(mesh, 5.16, 3.91, z);
  // Inlaid rings echo the suspended model, with distance marks at the poles.
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8,
      sine = Math.sin(angle),
      cosine = Math.cos(angle);
    mesh.box(
      5.16 + 1.58 * sine,
      0.024,
      z + 1.58 * cosine,
      0.61,
      0.017,
      0.085,
      i % 4 ? brass : frost,
      i % 4 ? metal : glow,
      angle,
    );
  }
  mesh.lamp(5.45, 2.73, z, 6, '#ffc378', 1.41);
}

// A return manifold opposite the last pump leaves the centre of the quay
// open. The main comes down into the island behind the operating wheels.
function manifold(mesh: DistrictMesh) {
  const x = 4.47,
    z = 34.63;
  solid(mesh, x, z, 2.58, 0.65, 1.2, ink);
  mesh.box(x, 0.68, z, 2.59, 0.08, 1.21, brass, metal);
  mesh.tube([x - 1.05, 1.43, z], [x + 1.05, 1.43, z], 0.32, cobalt, metal, 12);
  for (const side of sides) {
    const riser = x + side * 0.85;
    mesh.tube([riser, 0.7, z], [riser, 6.52, z], 0.21, slate, metal, 10);
    mesh.tube([riser, 6.28, z], [riser, 6.72, z], 0.33, brass, metal, 10);
    for (const y of [1.06, 1.76, 3.28, 4.93]) mesh.tube([riser, y, z], [riser, y + 0.14, z], 0.26, brass, metal, 10);
    const valve = x + side * 0.53;
    mesh.tube([valve, 1.43, z], [valve, 1.43, z - 0.41], 0.23, steel, metal, 8);
    handwheel(mesh, valve, 1.43, z - 0.54);
    mesh.box(riser, 4.01, z - 0.2, 0.16, 1.54, 0.11, ink);
    mesh.box(riser, 4.13, z - 0.26, 0.08, 1.17, 0.04, frost, glow);
  }
  mesh.tube([x - 0.85, 6.52, z], [x + 0.85, 6.52, z], 0.19, slate, metal, 10);
  mesh.box(x, 2.49, z - 0.22, 2.29, 0.64, 0.29, ink);
  mesh.sign(x, 2.49, z - 0.38, 1.96, 0.38, 'MANIFOLD', frost);
  mesh.box(x, 2.93, z, 2.6, 0.16, 1.21, cobalt);
  mesh.box(x, 2.83, z - 0.54, 2.45, 0.07, 0.08, brass, glow);
}

// Pressure columns at the two corners of the exchange handle the return
// lines. The narrow cabinets under them also close both service alleys.
function receiver(mesh: DistrictMesh, side: number) {
  const x = 9.61 * side;
  solid(mesh, x, 41.86, 2.51, 1.13, 11.86, slate);
  still(mesh, x, 37.52, 1.18, side === 1 ? 13.4 : 10.5, cobalt);
  mesh.box(x, 1.44, 36.09, 2.4, 0.68, 0.34, ink);
  for (const offset of sides) {
    mesh.box(x + offset * 1.06, 1.11, 35.88, 0.15, 2.22, 0.18, brass, metal);
    const branch = x + offset * 0.67;
    mesh.tube([branch, 1.11, 40.56], [branch, 8.7, 40.56], 0.42, slate, metal, 10);
    mesh.tube([branch, 8.63, 40.56], [branch, 8.63, 37.52], 0.39, slate, metal, 10);
    for (const y of [1.31, 4.83, 8.11])
      mesh.tube([branch, y, 40.56], [branch, y + 0.18, 40.56], 0.47, brass, metal, 10);
  }
  for (let i = -3; i <= 3; i++) mesh.box(x + i * 0.25, 1.47, 35.9, 0.13, 0.29, 0.07, i > 1 ? brass : frost, glow);
  mesh.box(x, 7.98, 36.37, 1.79, 1.79, 0.32, ink);
  mesh.glyph(x, 7.98, 36.19, 1.49);
}

export function jovian(mesh: DistrictMesh) {
  perimeter(mesh, ink, cobalt, frost, -1);
  // Unbroken mains follow the pier, turn out over the last pump and enter
  // each column from the side, leaving the workshop roof clear.
  for (const side of sides) {
    const x = 5.32 * side;
    mesh.tube([x, 6.52, 9], [x, 6.52, 34.79], 0.31, cobalt, metal, 10);
    mesh.tube([x, 6.52, 9], [8.84 * side, 6.52, 9], 0.32, cobalt, metal, 10);
    mesh.tube([x, 6.52, 34.63], [9.61 * side, 6.52, 34.63], 0.33, cobalt, metal, 10);
    mesh.tube([9.61 * side, 6.52, 34.45], [9.61 * side, 6.52, 37.52], 0.32, cobalt, metal, 10);
    mesh.box(x, 6.9, 21.8, 0.55, 0.23, 25.6, ink);
    for (const z of [9.27, 16.36, 23.21, 30.3, 34.42]) {
      mesh.tube([x, 6.52, z], [x, 6.52, z + 0.23], 0.37, brass, metal, 8);
      mesh.box(x, 6.07, z, 0.18, 0.14, 0.51, frost, glow);
      mesh.box(x, 6.16, z, 0.32, 0.18, 0.63, ink);
    }
    mesh.box(3.07 * side, 0.018, 22.2, 0.09, 0.034, 26.88, brass, 0);
    for (let i = 0; i < 11; i++) mesh.box(2.47 * side, 0.019, 9 + i * 2.53, 0.16, 0.031, 1.2, '#9ab8c6', 0);
    receiver(mesh, side);
  }
  still(mesh, 8.14, 12.2, 2.39, 8.9, cobalt);
  still(mesh, -8.17, 20.93, 2.34, 12.49, slate);
  still(mesh, 8.18, 30.46, 2.39, 9.22, cobalt);
  still(mesh, -8.14, 34.1, 1.29, 7.53, cobalt);
  pump(mesh, 1, 12.07);
  pump(mesh, -1, 20.98);
  pump(mesh, 1, 30.57);
  pump(mesh, -1, 34.1);
  shed(mesh, -1, 13.56, cobalt);
  weighHouse(mesh);
  shed(mesh, -1, 28.71, '#387d93');
  manifold(mesh);
  // Mount each station's number on its own side of the cross brace. The
  // centre sightline under the pipes leads right to the envoy and crest.
  for (const z of [16.5, 33.8]) {
    const station = z < 25 ? 4.54 : -4.54;
    mesh.box(0, 7.21, z, 21.7, 0.52, 0.82, slate);
    mesh.tube([-5.4, 6.52, z], [5.4, 6.52, z], 0.32, cobalt, metal, 10);
    for (const side of sides) {
      mesh.beam([8.95 * side, 9.49, z], [4.27 * side, 7.44, z], 0.19, steel, metal);
      mesh.box(8.98 * side, 9.5, z, 3.89, 0.38, 0.61, slate);
      mesh.box(station + 1.29 * side, 6.19, z, 0.2, 1.7, 0.28, brass, metal);
      mesh.box(4.91 * side, 6.78, z, 0.43, 1.19, 0.86, ink);
    }
    mesh.box(station, 5.36, z, 3.56, 1.06, 0.37, ink);
    mesh.box(station, 4.83, z, 3.56, 0.088, 0.38, brass);
    mesh.sign(station, 5.35, z - 0.205, 3.1, 0.59, z < 25 ? 'FUEL  /  01' : 'DOCK  /  02', frost);
    mesh.lamp(station, 4.14, z - 0.31, 5.5, frost, 1.2);
  }
  // Cargo shuttle runs on two hydraulic rams above the weigh house.
  for (const side of sides) {
    mesh.box(side * 3.48, 8.4, 16.5, 0.63, 1.63, 0.61, cobalt);
    mesh.box(side * 2.12, 9.18, 16.5, 3.6, 0.46, 0.74, ink, 6);
    mesh.tube([side * 3.56, 8.77, 16.5], [side * 1.37, 8.77, 16.5], 0.118, brass, 6);
    mesh.tube([side * 1.44, 8.77, 16.5], [0, 8.77, 16.5], 0.084, steel, 6);
    mesh.box(side * 0.61, 5.14, 16.5, 0.056, 1.83, 0.078, steel, 51);
  }
  mesh.box(0, 5.91, 16.5, 1.77, 0.57, 0.86, cobalt, 51);
  mesh.box(0, 6.13, 16.5, 4.84, 0.13, 0.88, brass, 42);
  mesh.box(0, 3.95, 16.5, 2.54, 1.13, 1.26, ink, 51);
  for (const side of sides) {
    mesh.box(side * 0.76, 3.95, 16.5, 0.135, 1.28, 1.36, brass, 51);
    mesh.box(side * 0.62, 3.95, 16.5 + side * 0.66, 0.64, 0.19, 0.06, frost, 51);
  }
  mesh.lamp(3.76, 2.96, 12.72, 4, brass, 1.1);
  mesh.lamp(-3.98, 2.96, 33.29, 4, brass, 1.1);
}
