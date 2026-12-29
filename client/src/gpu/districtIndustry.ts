import type { DistrictMesh } from './districtMesh.ts';

import {
  sides,
  metal,
  glow,
  iron,
  coal,
  steel,
  oxide,
  scarlet,
  amber,
  hot,
  brass,
  solid,
  perimeter,
} from './industrialFrame.ts';

// A drive unit on the overhead line. Stacked flanges leave the annular combustion liner
// visible from the street. The blades are offset at the hub to give each one pitch.
function drive(mesh: DistrictMesh) {
  const axis = (start: number, end: number, radius: number, color: string, material = metal) =>
    mesh.tube([0, 5.8, start], [0, 5.8, end], radius, color, material, 16);
  axis(20.8, 25.5, 1.98, iron);
  axis(20.55, 21.25, 2.15, oxide);
  axis(20.42, 20.55, 2.04, steel);
  axis(20.39, 20.42, 1.91, coal);
  axis(20.35, 20.39, 1.66, hot, glow);
  axis(20.31, 20.35, 1.42, coal);
  axis(20.26, 20.31, 0.94, amber, glow);
  axis(19.99, 20.26, 0.69, iron);
  axis(19.9, 19.99, 0.47, oxide);
  axis(19.84, 19.9, 0.25, amber, glow);
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    mesh.beam(
      [0.56 * x - 0.29 * y, 5.8 + 0.56 * y + 0.29 * x, 20.14],
      [1.44 * x, 5.8 + 1.44 * y, 20.22],
      0.17,
      steel,
      metal,
    );
    mesh.beam([1.84 * x, 5.8 + 1.84 * y, 20.37], [2.13 * x, 5.8 + 2.13 * y, 20.37], 0.18, iron, metal);
    mesh.beam([1.96 * x, 5.8 + 1.96 * y, 21.21], [1.96 * x, 5.8 + 1.96 * y, 25.27], 0.25, i % 2 ? oxide : coal, metal);
  }
  axis(24.9, 25.45, 2.16, oxide);
  axis(25.45, 25.65, 1.8, steel);
  axis(25.65, 26.4, 1.48, iron);
  axis(26.4, 26.48, 1.33, hot, glow);
  axis(26.48, 26.6, 1.16, coal);
  axis(26.6, 26.69, 0.49, amber, glow);
  for (let i = 0; i < 12; i++) {
    const x = Math.cos((i * Math.PI) / 6),
      y = Math.sin((i * Math.PI) / 6);
    mesh.beam([0.5 * x, 5.8 + 0.5 * y, 26.61], [1.08 * x, 5.8 + 1.08 * y, 26.61], 0.12, steel, metal);
  }

  const bents = [14.75, 23, 33.2];
  for (const side of sides) {
    const x = side * 5.15;
    mesh.box(x, 10.6, 23.6, 0.66, 0.65, 24.2, iron, metal);
    mesh.box(x, 10.24, 23.6, 0.86, 0.15, 24.2, steel, metal);
    for (const z of bents) {
      solid(mesh, x, z, 1.12, 1.5, 1.26, iron);
      mesh.box(x, 5.8, z, 0.68, 9.4, 0.76, oxide, metal);
      mesh.box(x, 5.77, z - 0.39, 0.39, 8.65, 0.04, coal, metal);
      mesh.box(x, 2.32, z - 0.43, 0.13, 1.26, 0.05, amber, glow);
      for (const offset of sides) mesh.beam([x, 7.95, z], [x, 10.5, z + offset * 2.3], 0.32, steel, metal);
      mesh.beam([x, 7.6, z], [side * 2.45, 10.6, z], 0.44, iron, metal);
    }
  }
  for (const z of bents) mesh.box(0, 10.55, z, 10.5, 0.56, 0.6, oxide);
  // The casting sign rides the first crossbeam. Keep the view under the suspended
  // turbine clear all the way through the street to the original forge counter.
  for (const side of sides) {
    const x = side * 3.07;
    mesh.tube([x, 10.37, 14.75], [x, 7.77, 14.75], 0.085, steel, metal);
    mesh.box(x, 7.95, 14.75, 0.34, 0.22, 0.48, scarlet, metal);
  }
  mesh.box(0, 7.22, 14.75, 7.03, 1.3, 0.4, coal);
  mesh.sign(0, 7.22, 14.53, 6.05, 0.82, 'CASTING HOUSE', amber);
  mesh.box(0, 6.57, 14.75, 7.17, 0.09, 0.48, oxide);
  for (const z of [21, 25.2]) {
    mesh.box(0, 11.22, z, 11.05, 0.77, 0.6, oxide);
    mesh.box(0, 10.86, z, 10.7, 0.18, 0.81, iron, metal);
    mesh.box(0, 10.3, z, 3.7, 1, 0.96, iron, metal);
    mesh.box(0, 10.32, z, 2.94, 0.14, 1.01, amber, glow);
    for (const side of sides) {
      mesh.beam([1.38 * side, 9.94, z], [2.24 * side, 5.86, z], 0.12, steel, metal);
      mesh.box(2.14 * side, 5.83, z, 0.48, 0.89, 0.68, scarlet, metal);
      mesh.box(5.15 * side, 11.37, z, 0.93, 1.11, 1.09, coal);
    }
  }
  mesh.lamp(0, 4.65, 19.3, 7, hot, 1.5);
  mesh.lamp(0, 4.9, 27, 6, amber, 1.2);
}

// The stock runs on rollers into a twin-ram press. A low sill keeps the light
// under the tool visible even to someone standing right beside the bed.
function press(mesh: DistrictMesh, side: number, z: number) {
  const x = side * 7.66;
  solid(mesh, side * 8.61, z, 4.4, 9.5, 5.6, iron);
  solid(mesh, side * 5.28, z, 2.3, 0.86, 4.32, coal);
  mesh.box(5.28 * side, 0.86, z, 2.43, 0.18, 4.46, steel, metal);
  mesh.box(5.92 * side, 4.7, z, 3.46, 1.33, 4.65, oxide);
  mesh.box(5.84 * side, 4, z, 3.6, 0.24, 4.82, coal);
  for (const offset of sides) {
    const end = z + offset * 1.37;
    mesh.tube([5.46 * side, 3, end], [5.46 * side, 3.93, end], 0.49, iron, metal, 10);
    mesh.tube([5.46 * side, 2, end], [5.46 * side, 3.1, end], 0.31, steel, metal, 10);
    mesh.beam([x, 7, end], [4.61 * side, 5.12, end], 0.45, steel, metal);
    mesh.box(5.35 * side, 0.52, z + offset * 2, 2.55, 0.92, 0.18, oxide);
  }
  // The two supply lines descend from the gallery into the pressure head.
  for (const offset of sides) {
    const line = z + offset * 1.77;
    mesh.tube([5.87 * side, 5.19, line], [5.87 * side, 6.74, line], 0.149, iron, metal, 8);
    mesh.tube([5.87 * side, 6.7, line], [6.81 * side, 7.48, line], 0.155, iron, metal, 8);
    mesh.tube([6.81 * side, 7.48, line], [6.81 * side, 7.48, line + offset * 1.83], 0.15, iron, metal, 8);
    mesh.tube(
      [6.81 * side, 7.48, line + offset * 1.83],
      [8.63 * side, 7.48, line + offset * 1.83],
      0.15,
      iron,
      metal,
      8,
    );
    mesh.tube([5.87 * side, 5.39, line], [5.87 * side, 5.59, line], 0.2, scarlet, metal, 8);
    mesh.box(4.13 * side, 4.73, z + offset * 1.76, 0.2, 1.05, 0.58, iron, metal);
    mesh.box(4.01 * side, 4.73, z + offset * 1.76, 0.06, 0.14, 0.45, amber, glow);
  }
  for (let i = -3; i <= 3; i++) {
    const line = z + 0.39 * i;
    mesh.beam([4.18 * side, 4.31, line - 0.15], [4.18 * side, 5.1, line + 0.15], 0.16, coal, metal);
  }
  mesh.box(5.48 * side, 2.29, z, 1.99, 0.61, 3.48, iron, 50);
  mesh.box(5.48 * side, 1.95, z, 1.62, 0.14, 3.15, steel, 50);
  for (let i = -3; i <= 3; i++) {
    const rail = z + i * 0.49;
    mesh.tube([4.24 * side, 1.09, rail], [6.48 * side, 1.09, rail], 0.16, iron, metal, 6);
    if (i % 2 === 0) mesh.box(5.13 * side, 1.39, rail, 2.36, 0.28, 0.34, i ? hot : amber, 49);
  }
  // Refractory channel below the press. A rack on the aisle edge
  // locates one photonic carbine housing under each pair of electrodes.
  mesh.box(4.25 * side, 1.03, z, 0.38, 0.111, 4.24, hot, 49);
  for (let i = -1; i <= 1; i++) {
    const line = z + 1.37 * i;
    mesh.box(side * 4.39, 1.58, line, 1.41, 0.14, 0.29, coal, 6);
    mesh.box(side * 4.17, 1.68, line, 0.61, 0.11, 0.22, oxide, 6);
    mesh.box(side * 4, 1.78, line, 0.26, 0.15, 0.21, steel, 6);
    mesh.box(side * 3.84, 1.59, line, 0.39, 0.16, 0.19, steel, 6);
    mesh.box(side * 3.625, 1.59, line, 0.07, 0.14, 0.14, hot, 41);
    for (const dir of sides) mesh.box(4.19 * side, 1.65, line + dir * 0.16, 0.27, 0.11, 0.038, amber, 41);
  }
  mesh.lamp(3.97 * side, 1.7, z, 5, hot, 1.6);
}

function stock(mesh: DistrictMesh, x: number, z: number) {
  solid(mesh, x, z, 2.22, 0.36, 4.8, iron);
  for (const step of sides) {
    mesh.box(x + step * 0.98, 0.95, z, 0.18, 1.9, 4.66, oxide);
    mesh.box(x + step * 1.02, 1.86, z, 0.19, 0.12, 4.67, steel, metal);
    mesh.box(x + step * 1.05, 0.77, z, 0.13, 0.79, 3.58, iron);
    mesh.box(x + step * 1.08, 0.78, z, 0.11, 0.065, 2.17, amber, glow);
    mesh.box(x + step * 0.6, 0.28, z - 2.399, 0.37, 0.21, 0.03, coal, metal);
    for (let i = -1; i <= 1; i++) {
      const rail = z + i * 0.89;
      mesh.box(x + step * 1.09, 1.45, rail, 0.08, 0.65, 0.16, steel, metal);
    }
    for (const offset of sides) mesh.box(x + step * 0.98, 1.06, z + offset * 1.99, 0.28, 2.12, 0.23, coal, metal);
  }
  for (let row = 0; row < 3; row++) {
    for (let i = -2; i <= 2; i++) {
      mesh.box(
        x + i * 0.35,
        0.52 + row * 0.34,
        z + 0.1 * ((i + row) % 2),
        0.32,
        0.3,
        4.58,
        row === 2 ? '#9f7260' : steel,
        metal,
      );
    }
  }
  for (const offset of sides) mesh.box(x, 1.43, z + offset * 1.42, 1.94, 0.08, 0.18, coal, metal);
}

// Walk between the barrier and the lathe for a close view of the impellers
// from either end of the bay. The spindle clears the entire length of the bed.
function inspectionBay(mesh: DistrictMesh) {
  const x = -8.98;
  solid(mesh, x, 28, 2.86, 0.66, 6.39, iron);
  mesh.box(x, 0.68, 28, 2.98, 0.14, 6.48, steel, metal);
  mesh.box(x, 5.51, 28, 3.38, 0.31, 7.8, oxide);
  mesh.box(-10.52, 2.68, 28, 0.27, 5.28, 7.2, iron);
  mesh.block(-10.52, 28, 0.66, 7.2);
  for (let i = -4; i <= 4; i++) {
    mesh.box(-10.31, 2.72, 28 + i * 0.74, 0.23, 5, 0.24, coal, metal);
    mesh.box(-10.18, 3.54, 28 + i * 0.74, 0.06, 2.68, 0.07, '#ffb76d', glow);
  }
  // Twin inspection lamps ride the overhead rail.
  mesh.box(-7.35, 5.29, 28, 1.1, 0.46, 8.1, coal, metal);
  mesh.box(-7.35, 5.03, 28, 0.54, 0.09, 6.67, '#ffefc5', glow);
  mesh.box(-7.34, 4.38, 28, 0.25, 0.25, 7.57, steel, metal);
  for (const side of sides) {
    const end = 28 + side * 2.64;
    mesh.box(x, 1.36, end, 1.68, 1.5, 0.46, oxide);
    mesh.box(x, 2, end, 1.94, 0.58, 0.59, iron, metal);
    mesh.tube([x, 1.93, end - 0.41], [x, 1.93, end + 0.41], 0.66, steel, metal, 10);
    mesh.box(-7.53, 1.31, end, 0.25, 1.44, 0.35, scarlet);
    mesh.box(-7.92, 1.77, end, 0.64, 0.29, 0.22, steel, metal);
    mesh.box(-7.37, 1.54, end, 0.09, 0.19, 0.23, coal);
    mesh.box(-7.3, 1.54, end, 0.05, 0.11, 0.12, amber, glow);
    mesh.beam([-7.35, 4.38, end], [-7.35, 5.17, end], 0.14, steel, metal);
    mesh.box(-7.35, 4.18, end, 0.57, 0.36, 0.52, oxide);
    mesh.beam([-7.4, 4.03, end], [-7.76, 3.64, end - 0.41 * side], 0.28, coal, metal);
    mesh.box(-7.79, 3.58, end - 0.44 * side, 0.34, 0.15, 0.39, amber, glow);
    mesh.box(-7.51, 0.37, end - 0.9 * side, 0.13, 0.19, 1.46, coal);
    for (let i = 0; i < 5; i++)
      mesh.box(
        -7.43,
        0.37,
        end - (0.39 + i * 0.24) * side,
        0.05,
        0.11,
        0.14,
        i < 3 ? hot : steel,
        i < 3 ? glow : metal,
      );
  }
  mesh.tube([x, 1.93, 24.82], [x, 1.93, 31.18], 0.39, steel, metal, 12);
  for (let i = -3; i <= 3; i++) {
    const z = 28 + i * 0.61;
    const radius = 1.09 - Math.abs(i) * 0.125;
    mesh.tube([x, 1.93, z - 0.19], [x, 1.93, z + 0.19], radius, i % 2 ? iron : '#ab674a', metal, 12);
    mesh.tube([x, 1.93, z - 0.06], [x, 1.93, z + 0.06], radius + 0.032, i % 2 ? steel : hot, i % 2 ? metal : glow, 12);
  }
  // Retractable callipers bridge the guide rail and frame the widest journal.
  for (const side of sides) {
    mesh.beam([-7.35, 4.38, 28], [-8.48, 3.43, 28 + side * 0.39], 0.19, steel, metal);
    mesh.box(-8.48, 3.31, 28 + side * 0.39, 0.44, 0.43, 0.26, scarlet);
    mesh.box(-8.48, 3.07, 28 + side * 0.39, 0.14, 0.14, 0.14, amber, glow);
  }
  solid(mesh, -4.18, 28, 0.43, 0.27, 3.62, iron);
  for (const side of sides) {
    const end = 28 + side * 1.68;
    mesh.box(-4.18, 0.74, end, 0.17, 1.48, 0.17, oxide);
    mesh.box(-4.18, 1.49, end, 0.14, 0.06, 0.14, amber, glow);
    mesh.box(-5.45, 0.022, 28 + side * 3.45, 4.68, 0.019, 0.12, brass);
  }
  for (const y of [0.6, 1.18]) mesh.box(-4.18, y, 28, 0.12, 0.11, 3.41, brass, metal);
  mesh.beam([-5.15, 5.34, 23], [-3.09, 4.35, 22.43], 0.14, steel, metal);
  mesh.box(-3.68, 4.03, 22.43, 2.55, 0.73, 0.26, coal);
  mesh.box(-3.68, 3.68, 22.43, 2.59, 0.069, 0.27, scarlet);
  mesh.sign(-3.68, 4.03, 22.27, 2.31, 0.42, 'ROTOR BAY', amber);
  mesh.lamp(-6.92, 3.62, 28, 6, '#ffd1a2', 1.48);
}

// Fan housings and intake louvres repeat the turbine motif over the loading
// slips. Ground-level cabinets sit against the wall beyond each rack.
function ventBank(mesh: DistrictMesh, side: number, z: number) {
  solid(mesh, side * 7.96, z, 1.33, 1.67, 2.92, iron);
  mesh.box(side * 7.94, 1.69, z, 1.44, 0.12, 3.05, steel, metal);
  mesh.box(side * 7.25, 0.88, z, 0.16, 1.2, 2.34, coal);
  for (let i = 0; i < 5; i++) mesh.box(side * 7.13, 0.43 + 0.21 * i, z, 0.14, 0.089, 2.07, steel, metal);
  mesh.tube([8.34 * side, 4.13, z], [7.63 * side, 4.13, z], 1.32, oxide, metal, 12);
  mesh.tube([7.63 * side, 4.13, z], [7.51 * side, 4.13, z], 1.12, coal, 0, 12);
  mesh.tube([7.51 * side, 4.13, z], [7.29 * side, 4.13, z], 0.27, scarlet, metal, 8);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4,
      along = Math.cos(angle),
      rise = Math.sin(angle);
    mesh.beam(
      [7.43 * side, 4.13 + 0.21 * rise, z + 0.21 * along],
      [7.43 * side, 4.13 + 0.97 * rise + 0.23 * along, z + 0.97 * along - 0.23 * rise],
      0.16,
      steel,
      metal,
    );
  }
  for (const offset of sides) {
    const end = z + offset * 1.05;
    mesh.box(7.92 * side, 2.49, end, 0.82, 1.6, 0.37, iron, metal);
    mesh.box(7.47 * side, 2.42, end, 0.12, 0.89, 0.13, amber, glow);
  }
}

// Split the end furnace into two narrow fireboxes at the shoulders of the
// original forge. The ducts connect to the drive, with a service rack beneath.
function hearth(mesh: DistrictMesh, side: number) {
  const x = side * 9.6;
  solid(mesh, x, 41.79, 2.5, 7.15, 11.98, oxide);
  mesh.box(x, 3.56, 35.7, 2.26, 6.8, 0.28, iron);
  mesh.box(x, 4.56, 35.53, 1.89, 3.96, 0.14, coal);
  mesh.box(x, 4.56, 35.44, 1.61, 3.66, 0.1, hot, glow);
  mesh.box(x, 3.16, 35.37, 1.61, 0.83, 0.06, amber, glow);
  for (let i = -2; i <= 2; i++) mesh.box(x + 0.32 * i, 4.56, 35.31, 0.14, 3.9, 0.14, iron, metal);
  for (const y of [2.63, 4.96, 6.49]) mesh.box(x, y, 35.23, 1.93, 0.17, 0.18, steel, metal);
  mesh.box(x, 1.28, 35.52, 1.95, 1.98, 0.17, coal);
  mesh.glyph(x, 1.28, 35.41, 1.48);
  const height = side === 1 ? 19 : 16.8;
  for (const z of [37.65, 43.2]) {
    const top = z < 40 ? height : height - 3.8;
    mesh.tube([x, 7, z], [x, top, z], 1.03, iron, metal, 12);
    for (const y of [7.35, 10.1, top - 1.65, top - 0.41])
      mesh.tube([x, y, z], [x, y + 0.41, z], 1.19, oxide, metal, 12);
    mesh.tube([x, top - 0.85, z], [x, top - 0.63, z], 1.05, hot, glow, 12);
    mesh.beam([x, 7, z + 2.48], [x, 10.33, z], 0.38, steel, metal);
  }
  mesh.lamp(side * 8.8, 4.72, 34.76, 4.6, hot, 1.36);
}

export function crimson(mesh: DistrictMesh) {
  perimeter(mesh, coal, oxide, amber, 1);
  for (const side of sides) {
    // A double tramway and narrow hot slots lead to the casting house.
    mesh.box(side * 1.72, 0.015, 22, 0.23, 0.03, 27.6, coal, metal);
    mesh.box(side * 1.72, 0.038, 22, 0.08, 0.02, 27.6, steel, metal);
    mesh.box(side * 2.48, 0.013, 22, 0.07, 0.024, 27.6, '#af7748', 0);
    for (let i = 0; i < 10; i++) {
      const z = 9.6 + 2.87 * i;
      mesh.box(side * 1.93, 0.02, z, 0.16, 0.033, 0.46, iron, metal);
      mesh.box(side * 1.93, 0.045, z, 0.11, 0.018, 0.065, amber, glow);
    }
    // Recessed rows of shift windows above the workshops.
    for (let i = 0; i < 3; i++) {
      const z = 12.45 + i * 7.77;
      const roof = 11 + ((i + (side > 0 ? 1 : 0)) % 3) * 2.5;
      const bayFloor = side === 1 ? 5.92 : i === 2 ? 5.62 : 0;
      mesh.box(9.52 * side, (roof + bayFloor) / 2, z, 2.53, roof - bayFloor, 7.68, i % 2 ? iron : '#593339');
      if (side === 1) {
        // Leave the bridge-facing shutters open. The original sill still
        // separates the stock from the open service gallery.
        solid(mesh, 9.31, z, 3.01, 0.79, 7.77, iron);
        mesh.box(9.31, 0.82, z, 3.07, 0.09, 7.77, steel, metal);
        mesh.box(10.72, 5.9, z, 0.26, 0.32, 7.77, oxide, metal);
        mesh.box(10.84, 5.78, z, 0.09, 0.074, 6.33, amber, glow);
      } else if (bayFloor) mesh.block(8.08 * side, z - 3.6, 0.55, 0.47);
      else mesh.block(9.31 * side, z, 3.01, 7.77);
      mesh.box(8.2 * side, roof - 0.48, z, 0.46, 0.54, 7.7, coal, metal);
      mesh.box(8.18 * side, roof - 1.94, z, 0.21, 1.72, 7.06, coal);
      for (let bay = -2; bay <= 2; bay++) {
        mesh.box(
          8.03 * side,
          roof - 1.85,
          z + bay * 1.33,
          0.14,
          1.17,
          1.09,
          (bay + i) % 3 ? '#f7ac69' : '#674845',
          (bay + i) % 3 ? glow : 0,
        );
      }
      mesh.box(8.08 * side, roof - 2.82, z, 0.88, 0.19, 7.68, steel, metal);
      mesh.box(8.08 * side, 4, z - 3.6, 0.55, 8, 0.47, oxide);
    }
    // Shoulder-height service shutters sit below the cable trays.
    for (const z of [12.4, 28]) {
      if (side === -1 && z === 28) continue;
      if (side < 0) {
        mesh.box(8.15 * side, 1.73, z, 0.3, 3.46, 4.34, coal);
        for (let i = 0; i < 6; i++) {
          mesh.box(7.96 * side, 0.29 + i * 0.53, z, 0.14, 0.48, 3.85, iron, metal);
        }
      } else {
        for (const dir of sides) mesh.box(8.08, 3.21, z + dir * 2.27, 0.36, 5.54, 0.16, iron, metal);
      }
      mesh.box(7.79 * side, 3.46, z, 0.82, 0.22, 4.7, oxide);
      mesh.box(7.71 * side, 3.31, z, 0.45, 0.07, 3.85, amber, glow);
      mesh.box(7.95 * side, 4.99, z, 0.61, 1.6, 4.2, coal);
      for (let i = -3; i <= 3; i++)
        mesh.box(7.61 * side, 4.99, z + i * 0.55, 0.11, 1.34, 0.41, i % 3 ? steel : scarlet, metal);
    }
    mesh.box(7.94 * side, 7.34, 22.35, 0.72, 0.26, 26.54, iron, metal);
    mesh.box(7.9 * side, 7.02, 22.35, 0.51, 0.43, 26.54, oxide);
    mesh.box(8.19 * side, 7.61, 31.12, 1.12, 1.85, 0.77, coal, metal);
    for (const y of [7.34, 8.1]) {
      mesh.tube([7.94 * side, y, 31.12], [9.6 * side, y, 33.08], 0.28, iron, metal, 10);
      mesh.tube([9.6 * side, y, 32.98], [9.6 * side, y, 37.68], 0.28, steel, metal, 10);
      for (const z of [33.4, 34.96]) mesh.tube([9.6 * side, y, z], [9.6 * side, y, z + 0.18], 0.35, scarlet, metal);
    }
    stock(mesh, side * 6.62, 11.6);
    mesh.lamp(side * 5.6, 3.1, 11.2, 6, amber, 0.92);
    hearth(mesh, side);
  }
  for (const side of sides) {
    const z = side < 0 ? 18.63 : 30.8;
    const x = side * 8.79;
    mesh.tube([x, 9, z], [x, 15.6, z], 0.94, iron, metal);
    for (const y of [10, 12.8, 15.3]) mesh.tube([x, y, z], [x, y + 0.23, z], 1.06, oxide, metal);
    mesh.tube([x, 15.5, z], [x, 15.68, z], 0.83, amber, 41);
  }
  drive(mesh);
  press(mesh, -1, 18.63);
  press(mesh, 1, 30.8);
  stock(mesh, 5.47, 18.52);
  inspectionBay(mesh);
  ventBank(mesh, 1, 19.1);
  ventBank(mesh, -1, 34.3);
}
