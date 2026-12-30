// From the Foundry fleet in the opening kit v8, src/fleet.hpp. Measurements stay in film units.
import type { CapitalKit } from './capitalKit.ts';

export function crimson(kit: CapitalKit) {
  // Long split-level slab with high command island and a separate lower keel.
  kit.hull(0, -1, 'black', [
    [-44, 8, 6],
    [-24, 10, 7],
    [8, 9, 6],
    [44, 6, 4],
  ]);
  kit.hull(0, -5.9, 'iron', [
    [-40, 5, 1, 1],
    [-26, 7, 3],
    [-14, 7, 4, -1],
    [14, 7, 3],
    [29, 6, 2],
    [46, 4, 0.8, 2],
  ]);
  kit.hull(0, -8, 'slate', [
    [-24, 2, 0.3, 0],
    [-17, 3, 2, -2],
    [-3, 3, 1.6, -2],
    [11, 2, 0.4],
  ]);
  kit.hull(0, 3.9, 'titan', [
    [-40, 7, 3],
    [-32, 11, 4],
    [-8, 11, 4],
    [4, 9, 3],
    [17, 8, 2.8],
    [36, 7.8, 2.35],
    [47, 4, 1.3, -0.6],
  ]);
  kit.hull(0, 7.4, 'slate', [
    [-36, 6, 1],
    [-27, 7, 2.5],
    [-19, 8, 3.5],
    [-11, 8, 2.4],
    [-2, 6, 1.3],
    [3, 3, 0.65, -0.7],
  ]);
  kit.bridge(10.1, -18, 4.4, 4);
  kit.hull(0, 1.6, 'slate', [
    [27, 7.2, 4],
    [36, 8.4, 6],
    [46, 8.4, 5],
    [50, 6, 3, 1],
  ]);
  kit.hull(0, 3, 'paint', [
    [31, 8.61, 4.56],
    [35.6, 8.62, 4.82],
  ]);
  kit.hull(0, 3, 'bone', [
    [36, 8.65, 4.87],
    [44, 8.52, 4.23],
    [47, 7.07, 3.22],
  ]);
  kit.box(0, 6.7, 40, 4.6, 1.8, 9, 'paint');
  kit.box(0, 3, 49.9, 9.5, 1, 1.1, 'black');
  for (let i = -3; i <= 3; i++) kit.light([i * 1.13, 3, 50.5], 'amber', 0.5);
  // Split bow ramp. The dark vertical lines are the recesses between
  // armored leaves, with a row of signal lamps under the red brow.
  kit.hull(0, 4.99, 'paint', [
    [47.8, 6.94, 1.27],
    [50.2, 5.41, 0.9],
    [50.83, 4.9, 0.44],
  ]);
  kit.box(0, 4.26, 50.51, 9.74, 0.48, 0.57, 'iron');
  kit.box(0, 0.87, 50.08, 9.23, 1.48, 0.68, 'iron');
  kit.hull(0, -1.25, 'slate', [
    [43.8, 5.8, 2.51],
    [48.53, 4.82, 2.1],
    [50.4, 3.51, 1.46],
  ]);
  kit.box(0, -1.15, 50.45, 4.28, 1.55, 0.44, 'black');
  for (let j = -2; j <= 2; j++) kit.box(0.811 * j, -1.15, 50.71, 0.41, 1.16, 0.34, 'slate');
  for (const side of [-1, 1]) {
    kit.hull(
      5.62 * side,
      1.4,
      'titan',
      [
        [45.32, 2.52, 3.93],
        [49.92, 1.18, 2.94],
        [50.94, 1.12, 2.52],
      ],
      0.52,
    );
    kit.box(side * 5.58, 1.94, 51, 1.31, 2.54, 0.28, 'paint');
    kit.box(side * 5.58, 0.12, 51, 1.55, 0.76, 0.3, 'black');
    kit.box(side * 5.58, 0.12, 51.2, 1.1, 0.48, 0.3, 'lamp');
    kit.box(side * 4.18, 3.47, 50.69, 0.34, 2.13, 0.32, 'slate');
    kit.box(side * 2.67, 1.28, 50.52, 2.29, 0.55, 0.31, 'titan');
    kit.row(side * 5.04, -3.52, 44, 3, 1.2, 'amber');
    kit.hull(3.4 * side, -3.35, 'iron', [
      [37, 2.5, 2],
      [43, 2.1, 2.8],
      [48, 1.5, 1.65],
    ]);
    kit.box(side * 3.4, -3.28, 48.03, 1.81, 1.43, 0.23, 'enamel');
    kit.light([side * 3.46, -3.44, 48.28], 'amber');
  }
  kit.mount(0, 6.5, 18, 8.5);
  kit.mount(0, 8.1, 5, 9.2);
  kit.engine(0, 1, -50, 5.8);
  kit.engine(0, -5.6, -47.6, 2.3, 'slate');
  for (const side of [-1, 1]) {
    // Service conduits along both armored terraces.
    kit.box(side * 5.6, 6.9, 17.8, 1.41, 1.3, 26.2, 'iron');
    kit.box(side * 5.1, -8.9, -7.2, 1.86, 1.61, 21.5, 'black');
    for (let j = 0; j < 3; j++) {
      const z = 10.2 + 6.5 * j;
      kit.box(side * 3.57, 6.7, z, 2.6, 1.17, 4.4, j === 0 ? 'slate' : 'iron');
      kit.box(side * 3.7, 7.29, z, 1.63, 0.33, 2.36, j === 0 ? 'bone' : 'slate');
      kit.light([side * 3.7, 7.5, z + 0.87], 'teal', 0.44);
      kit.box(side * 5, -9.75, -14 + j * 5.5, 2.07, 0.82, 2.46, 'slate');
    }
    kit.rod([side * 3, 8.45, 35.2], [side * 3, 8.45, 45], 'bone', 80);
    for (let j = 0; j < 3; j++) kit.box(side * 3.4, 8, -32 + j * 2.1, 4.6, 1.44, 1.2, 'iron');
    kit.row(side * 3.9, -11.1, -12, 5, 1.52, 'teal');
    kit.row(side * 5.4, 8.44, -10, 5, 1.33, 'amber');
    // Broadside trench with intermittent hangar apertures.
    kit.box(side * 9.13, -0.35, -0.8, 2.2, 3.3, 46, 'void');
    for (let i = 0; i < 7; i++) {
      const z = -20 + i * 6.7;
      kit.box(side * 10.18, -0.26, z, 1.2, 4, 1.3, 'slate');
      kit.box(side * 10.1, -1.55, z + 2.8, 1.8, 0.74, 4.4, 'titan');
      if (i % 3 !== 2) kit.row(side * 10.37, 0.36, z + 1.4, 3, 1.3, i % 3 === 0 ? 'teal' : 'amber');
      kit.box(side * 10.5, 3.74, z + 0.22, 2.7, 3.7, 5.89, i === 3 || i === 4 ? 'paint' : i % 2 ? 'titan' : 'slate');
      if (i === 4) kit.box(side * 11.96, 4, z - 0.6, 0.3, 2.7, 0.82, 'bone');
      kit.box(side * 9.1, -4.1, z, 3.1, 3.2, 5.8, i === 4 ? 'enamel' : 'iron');
      if (i % 2 === 0) kit.box(side * 8.97, 6.57, z, 1.7, 1.55, 5, 'slate');
    }
    kit.hull(side * 10.2, 0.3, 'slate', [
      [-40.3, 5, 4.8],
      [-34, 5.3, 5.3],
      [-25, 4.5, 5.8],
      [-20.5, 2, 2.2, 1, -side * 1.3],
    ]);
    for (let i = 0; i < 5; i++) kit.box(side * 14.97, -0.7, -38 + i * 2.57, 0.93, 4.5, 1.24, 'iron');
    kit.hull(side * 10.85, 5.8, 'paint', [
      [-39.5, 3.8, 1.3],
      [-30, 4, 1.65],
      [-26.5, 3.5, 0.8],
    ]);
    kit.box(side * 11.2, 7, -33.4, 2.7, 0.6, 6, 'enamel');
    kit.engine(side * 10.8, 1.1, -48.8, 4.4);
    kit.engine(side * 9, -5.4, -45.2, 2.45, 'iron');
    kit.box(side * 8.9, 3.2, 24, 3, 3.3, 10, 'slate');
    kit.box(side * 10.32, 3.1, 24, 1.03, 2.38, 7.3, 'iron');
    for (let j = -1; j <= 1; j++) {
      const sideZ = 24 + 1.88 * j;
      kit.box(side * 10.92, 3.1, sideZ, 0.37, 1.64, 1.16, j === 1 ? 'paint' : 'titan');
    }
    kit.box(side * 8.5, -1.9, 27, 1.53, 2.6, 12, 'iron');
    kit.rod([side * 7.7, 0, 43], [side * 7.7, 0, 50.72], 'silver', 63);
    kit.row(side * 8.63, 3.5, 37, 5, 1.42);
    kit.light([side * 15.67, -0.2, -32], side < 0 ? 'teal' : 'red', 0.78, true);
    kit.box(side * 4.8, 7.3, -3, 3.52, 2.4, 9.4, 'slate');
    for (let j = 0; j < 3; j++) kit.box(side * 4.8, 8.65, -6 + j * 2.52, 2.8, 0.57, 1.38, 'black');
    kit.box(side * 7.7, 3.7, -40, 3.5, 4.55, 5.2, 'iron');
    kit.box(side * 8.4, 3.8, -42.6, 1.76, 2.24, 0.5, 'brass');
    for (let i = 0; i < 5; i++) {
      kit.light([side * 11.22, -1.05, -18 + i * 1.25], 'amber', 0.44);
      kit.light([side * 11.29, -1.11, 7 + i * 1.26], 'teal', 0.44);
    }
    kit.row(side * 15.72, 2.81, -38, 6, 1.65);
    kit.mast(6.3 * side, 7.7, -22.9, 4, false);
    kit.mast(6.6 * side, -8.3, -17, -5.1, false);
  }
}
