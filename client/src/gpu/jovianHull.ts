// From the Foundry fleet in the opening kit v8, src/fleet.hpp. Measurements stay in film units.
import type { CapitalKit } from './capitalKit.ts';

export function jovian(kit: CapitalKit) {
  // Where sections end together, each ends a tenth short of the one before: in one plane they would flicker.
  // A front-mounted tug on an open refinery backbone and four pairs of reservoirs.
  kit.hull(0, 0.5, 'iron', [
    [-43, 8, 6],
    [-27, 7, 5],
    [27, 5, 6],
    [43, 5, 6],
  ]);
  kit.box(0, -5, 0, 8, 4, 66, 'black');
  kit.hull(0, 2.8, 'paint', [
    [24, 7.4, 6],
    [32, 10, 8],
    [41, 9.6, 8],
    [49, 5.8, 6, -1],
  ]);
  kit.hull(0, -3.6, 'slate', [
    [24.1, 6, 4],
    [33, 9, 6, -1.7],
    [42, 8.3, 4.1],
    [48.9, 4, 1.7, 1],
  ]);
  kit.box(0, 0.2, 48.8, 10.5, 2.52, 2.4, 'black');
  kit.box(0, 4.2, 49.2, 9.3, 2.92, 1.5, 'brass');
  // Tug bow, shuttered hold, brass pressure seals and work lights.
  kit.box(-0.45, 4.26, 50.12, 7.32, 1.88, 0.45, 'iron');
  for (let i = 0; i < 9; i++) {
    kit.box(i * 0.78 - 3.58, 4.26, 50.42, 0.48, 1.64, 0.33, i === 1 || i === 2 ? 'titan' : 'slate');
    if (i !== 4) kit.light([i * 1.04 - 4.13, 0.68, 50.04], 'teal');
  }
  kit.box(0, -0.64, 50.03, 8.71, 0.52, 0.38, 'slate');
  kit.box(0, -2.67, 49.41, 6.82, 1.1, 0.91, 'enamel');
  for (const side of [-1, 1]) {
    kit.hull(6.21 * side, -1.46, 'iron', [
      [39, 2.68, 4.01],
      [46, 2.44, 3.49],
      [49.3, 1.51, 2.19],
    ]);
    kit.box(side * 6.22, -1.25, 49.58, 2.47, 2.55, 0.81, 'brass');
    kit.box(side * 6.22, -1.32, 50.09, 1.89, 1.32, 0.31, 'black');
    kit.box(side * 6.22, -1.27, 50.24, 1.32, 0.53, 0.24, 'lamp');
    kit.hull(side * 5.88, 5.47, 'slate', [
      [40, 2.2, 4.4],
      [46, 1.41, 3.5],
      [48.6, 1.31, 2.71],
    ]);
    kit.box(side * 5.97, 6.36, 48.62, 0.86, 2.42, 0.38, 'iron');
    kit.box(side * 5.97, 4.36, 48.62, 1.7, 1.15, 0.41, 'titan');
    kit.rod([side * 6.5, 8.7, 40], [side * 6.5, 8.7, 48.5], 'brass', 76);
    for (let j = 0; j < 3; j++) kit.light([side * 5.95, 5.86 + 0.88 * j, 48.9], 'amber');
  }
  // Individual radiator doors sit under the tug's customs deck.
  kit.box(0, 6.86, 48.94, 7.8, 0.72, 0.53, 'enamel');
  kit.box(0, 6.87, 49.24, 5.1, 0.31, 0.17, 'silver');
  for (const side of [-1, 1]) {
    kit.rod([side * 1.65, 7.91, 48.57], [side * 1.65, 10.72, 40.56], 'slate', 135);
    kit.rod([side * 9.91, 3.8, 31.67], [side * 14.2, 4.66, 22.12], 'brass', 92);
    kit.rod([side * 14.2, 4.66, 22.12], [side * 9.46, -1.6, 31], 'titan', 92);
    kit.box(side * 3.57, -2.42, 49.53, 1.18, 1.03, 0.86, 'titan');
  }
  kit.bridge(10.3, 34, 5.7, 2.35);
  kit.box(0, 7.8, -4.5, 8.8, 4.7, 58.7, 'slate');
  for (let k = 0; k < 10; k++) {
    const z = -29 + k * 5.6;
    kit.box(0, 10, z, 5.9, 1.22, 4.6, k % 3 === 2 ? 'brass' : 'iron');
    kit.box(0, 10.6, z, 3.7, 0.2, 2.9, 'black');
  }
  kit.hull(0, 2, 'slate', [
    [-42.9, 10, 8],
    [-34, 12, 9],
    [-28, 10, 7],
  ]);
  kit.hull(0, -4, 'iron', [
    [-42.8, 9, 3],
    [-35, 13, 6],
    [-29, 12, 6],
  ]);
  kit.engine(0, 0, -47, 3.6, 'brass');
  for (const side of [-1, 1]) {
    kit.hull(side * 10, 0, 'paint', [
      [-42, 6.3, 7.5],
      [-33, 7, 8.8],
      [-28.1, 5.65, 7],
    ]);
    kit.engine(side * 10.4, 1.2, -50, 5.9, 'iron');
    kit.engine(side * 10, -6.8, -47.75, 2.66, 'brass');
    kit.box(side * 14, 8.4, -35, 3.8, 1.8, 8, 'brass');
    for (let i = 0; i < 4; i++) {
      const z = -21 + i * 12.55;
      for (let j = 0; j < 2; j++) {
        const x = side * (j ? 9.4 : 10.9),
          y = j ? -5.9 : 4.4;
        const radius = j ? 5.6 : 5.34;
        kit.ring(x, y, z, radius, 0, 11.7, j ? 'enamel' : 'paint', 10);
        kit.ring(x, y, z, radius * 1.023, 0, 8.4, j ? 'slate' : i % 2 ? 'titan' : 'slate', 10);
        for (const offset of [-3.3, 3.3]) kit.ring(x, y, z + offset, radius * 1.083, 0, 1.27, 'iron', 10);
        kit.box(side * (j ? 14.56 : 16.1), y + 0.2, z, 0.81, 1.2, 4.3, 'brass');
      }
      kit.box(side * 12, -0.65, z + 5.64, 4.7, 13.3, 1, 'black');
    }
    kit.box(side * 15.72, -0.4, -2.5, 0.88, 1.3, 48.9, 'iron');
    kit.rod([side * 13.2, 9.5, -27], [side * 13.2, 9.5, 22], 'brass', 63);
    kit.box(side * 9, -1, 35, 3.9, 3.8, 11, 'iron');
    kit.row(side * 11.07, 0.15, 30.2, 6, 1.8);
    kit.box(side * 10.6, 5, 32.1, 2.1, 6.5, 3.3, 'brass');
    kit.box(side * 15.7, 1.2, -35.1, 1.53, 6.73, 10, 'slate');
    for (let i = 0; i < 4; i++) kit.box(side * 16.52, 2, -38.65 + 2.1 * i, 0.67, 3.6, 1.04, 'black');
    kit.row(side * 16.56, -1.25, -38, 4, 1.5, 'teal');
    for (let k = 0; k < 4; k++) kit.row(side * 16.7, 5.84, -23 + 12.55 * k, 3, 1.88, 'amber');
    kit.box(side * 9.2, 9.7, -32, 5.2, 3.2, 5, 'slate');
    kit.box(side * 8.9, 9.1, -37, 3.7, 1.6, 4, 'black');
    kit.box(side * 9.5, -10.2, -31, 4.33, 2.67, 6.2, 'slate');
    kit.mast(side * 10.1, 7, -36, 6, side > 0);
    kit.light([side * 17.1, 4.4, -23], 'teal', 0.86, true);
  }
}
