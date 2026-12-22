// Where the wreck's live things stand, shared by the batches that build them and the frame that lights them.
import type { Point } from '../render/g.ts';

/** The gallery's ceiling height and the nave's, metres. */
export const wreckH = 4.83,
  naveH = 9.9;

/** The torn conductors that arc and spark: `[x, y, z]`. */
export const electric: readonly Point[] = [
  [-1.8, 2.6, -9],
  [1.92, 2.73, -18.4],
  [-3.03, 1.72, -28],
  [1.73, 2.98, -39.4],
  [-1.18, 2.84, -48],
  [5.7, 4.45, -72.4],
  [-5.9, 4.18, -58.7],
];

/** The crystal growths: `[side, z]`, and `true` third where it hangs from the ceiling. */
export const growth: readonly (readonly [number, number, boolean?])[] = [
  [-1, 3.5],
  [1, -4.3],
  [-1, -4.82],
  [1, -23.7],
  [-1, -25.4, true],
  [-1, -32.6],
  [1, -36.8, true],
  [1, -42.53],
  [-1, -46.7],
  [-1, -56.6],
  [1, -59.0],
  [1, -69.8],
  [-1, -74.5],
  [1, -76.8, true],
];

/** The hull's split seams: `[side, z]`. */
export const faults: readonly (readonly [number, number])[] = [
  [-1, -9.17],
  [1, -19.36],
  [-1, -27.98],
  [1, -39.1],
  [-1, -43.6],
  [1, -57.35],
  [-1, -64.26],
];

// A crooked containment leaf and emergency light at the end of a narrow
// cable. Hard specular edges stand out against the otherwise matte panels.
/** The hanging emergency lamps: `[side, z]`. */
export const lamps: readonly (readonly [number, number])[] = [
  [1, -8.71],
  [-1, -17.52],
  [1, -27.99],
  [-1, -39.02],
  [1, -47.25],
];

/** The broken ceiling vents: `[side, z, wall x, ceiling y]`. */
export const beams: readonly (readonly [number, number, number, number])[] = [
  [1, -2.51, 2.31, 4.51],
  [-1, -5.36, 2.36, 4.5],
  [1, -27.09, 2.35, 4.51],
  [-1, -37.85, 2.34, 4.51],
  [1, -48.29, 2.36, 4.51],
  [-1, -58.67, 5.42, 9.32],
  [1, -72.14, 5.42, 9.32],
];

export function inHangar(z: number): boolean {
  return (z >= -31 && z < -16) || (z >= -48 && z < -33);
}

// The same front surfaces stop the shoulder camera and receive the locker art.
// Each two-metre bay is positioned by its authoritative centre in the snapshot.
export const rackGate = { z: 300, halfDepth: 0.18, halfWidth: 3.4, height: 3.3, halfBay: 1 } as const;

// The suspended intake sign and the raised lid are part of the visual shell.
// Share their bounds with the shoulder camera while retaining the room's shot hull.
export const rackSign = { offset: 0.964, y: 3.39, width: 3.56, height: 0.697, depth: 0.171 } as const;
export const caseLid = { offset: 0.227, y: 0.357, width: 0.91, height: 0.32, depth: 0.067 } as const;
