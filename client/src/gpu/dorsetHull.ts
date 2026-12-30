// From the Foundry fleet in the opening kit v8, src/fleet.hpp. Measurements stay in film units.
import type { CapitalKit } from './capitalKit.ts';

export function dorset(kit: CapitalKit) {
  // Two swept outriggers, lavender armor and a recessed gold command deck.
  kit.hull(0, 0, 'iron', [
    [-41, 12, 4],
    [-28, 15, 7],
    [-3, 11, 6],
    [22, 6, 4],
    [43, 4, 3],
    [50, 1, 1.6],
  ]);
  kit.hull(0, 4, 'slate', [
    [-37, 9, 2],
    [-22, 11, 6],
    [3, 7, 4],
    [19, 5, 2],
    [38, 2, 1, -2],
  ]);
  kit.hull(0, 5.3, 'titan', [
    [-22, 7, 2],
    [-14, 9, 4],
    [3, 7, 3],
    [16, 4, 1.3],
    [37, 1, 0.66, -3],
  ]);
  kit.hull(0, 8.2, 'paint', [
    [-29, 3, 1],
    [-21, 6, 3.6],
    [-12, 4.9, 3],
    [2, 3.1, 0.53],
  ]);
  kit.hull(0, 9.4, 'glass', [
    [-12, 5, 2.1],
    [-4, 4.7, 2],
    [4, 2, 0.3, -1.6],
  ]);
  kit.hull(0, 11.35, 'brass', [
    [-14, 4.3, 0.62],
    [-4, 4.4, 0.47],
  ]);
  kit.hull(0, 2.44, 'paint', [
    [22, 4.38, 2.76],
    [39, 3.1, 2.1],
    [46, 2.1, 1.22, -0.44],
  ]);
  kit.hull(0, 4.25, 'brass', [
    [20, 1.63, 1.74],
    [34, 1.45, 1.24],
    [43, 1.08, 0.44, -0.86],
  ]);
  kit.box(0, 0, 49.51, 3.1, 1.42, 1.24, 'black');
  kit.box(0, 0.32, 50.25, 2.93, 0.52, 0.21, 'lamp');
  for (let i = -4; i <= 4; i++) kit.light([i * 0.61, 9.94, -0.16], 'amber');
  kit.engine(0, 0, -50, 5.9, 'enamel');
  for (const side of [-1, 1]) {
    kit.hull(side * 6.92, 0, 'paint', [
      [27, 2.73, 2.31],
      [34, 2.5, 2.13],
      [40, 1.31, 1.52],
    ]);
    kit.box(side * 6.92, 0, 40.28, 2.14, 1.52, 1.07, 'iron');
    kit.box(side * 6.92, 0.42, 40.91, 1.87, 0.49, 0.41, 'teal');
    kit.rod([side * 6.22, 2.83, 22], [side * 6.22, 2.02, 38.54], 'brass', 64);
    for (let i = 0; i < 7; i++) kit.light([side * (12.3 + 1.48 * i), 2.52, -2.1 - i * 2.14], 'amber');
    kit.hull(0, 0, 'slate', [
      [-45, 5, 2.8, 1, side * 24],
      [-32, 9, 3.2, 1, side * 20],
      [-13, 8, 3.6, 0, 14 * side],
      [11, 4.5, 2.6, 0, 9 * side],
      [37, 1, 1.6, 0.2, 6 * side],
    ]);
    kit.hull(0, 2.2, 'paint', [
      [-42, 4, 1.1, 1.6, 23 * side],
      [-29, 7.8, 1.8, 1, 19 * side],
      [-9, 6.8, 2.4, 0, 13 * side],
      [9, 4, 1.1, 0, 9.5 * side],
      [29, 1, 0.65, 0, 7 * side],
    ]);
    kit.hull(0, 1.7, 'bone', [
      [-41, 1, 1.3, 1, 28.2 * side],
      [-29, 1, 1.6, 0.6, 26.4 * side],
      [-11, 1.2, 1.8, 0.2, 20 * side],
      [8, 0.8, 1.1, 0, 13.3 * side],
    ]);
    kit.hull(side * 11.2, 0, 'silver', [
      [-40, 4.4, 5.2],
      [-28, 5.9, 5.2],
      [-8, 3.2, 3.3],
      [15, 2, 2.3, 0, -1 * side],
      [39, 0.6, 1, 0, -4 * side],
    ]);
    kit.engine(side * 11.5, 0, -49, 4.8, 'paint');
    kit.engine(side * 23.4, 0.3, -47, 2.9, 'iron');
    kit.hull(0, 0, 'enamel', [
      [-43, 1.12, 6.7, 10, 19 * side],
      [-35, 1.8, 5.1, 7.25, 18 * side],
      [-20, 2, 0.71, 4.4, 15 * side],
    ]);
    kit.box(side * 18.68, 10, -39, 2.51, 0.91, 7.3, 'brass');
    // Two inset service panels on the silver outriggers.
    for (let layer = 0; layer < 2; layer++) {
      const x = 15.96 - 1.05 * layer,
        z = -22 + 8.6 * layer;
      kit.box(x * side, 0.06, z, 2.08, 2.95, 5.73, 'iron');
      kit.box((x + 1.07) * side, 0.21, z, 0.26, 1.7, 4.3, 'slate');
      kit.box((x + 1.2) * side, 0.61, z + 1.64, 0.27, 0.4, 0.77, 'bone');
    }
    for (let i = 0; i < 4; i++) kit.box(side * 11.4, 5.2, -32 + i * 4, 4.12, 0.67, 2.3, 'black');
    for (let j = 0; j < 4; j++) {
      kit.box(side * 15, -2.3, -24 + j * 3.43, 4, 1.52, 1.3, j === 0 ? 'brass' : 'iron');
      kit.box(side * 11.4, -5.11, -34 + j * 4.68, 3.34, 1.11, 2.9, 'black');
    }
    kit.box(side * 7.7, 7.1, -11, 3.81, 1.13, 12, 'iron');
    for (let j = 0; j < 4; j++) kit.box(side * 7.73, 7.8, -15 + j * 2.27, 2.57, 0.6, 1.16, 'slate');
    kit.box(side * 4.51, -6.85, -12, 1.6, 1.21, 19.2, 'slate');
    kit.box(side * 19.7, 5.33, -31.8, 3.26, 1.4, 7.9, 'paint');
    kit.row(side * 19.48, -3.24, -27, 4, 1.81, 'teal');
    kit.row(side * 5.22, 9.68, -11.2, 5, 1.62);
    kit.rod([side * 7, 0, 24], [side * 7, 0, 48], 'silver', 34);
    kit.box(side * 8, 0, 27, 2, 2, 19, 'iron');
    kit.light([side * 28.65, 2, -40], side < 0 ? 'red' : 'teal', 0.8, true);
  }
  kit.hull(0, -5, 'enamel', [
    [-24, 6, 2.6],
    [0, 5, 2],
    [22, 1, 0.4, 1],
  ]);
  kit.mast(0, -6, -19, -6.75);
}
