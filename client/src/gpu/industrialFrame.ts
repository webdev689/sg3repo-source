import type { DistrictMesh } from './districtMesh.ts';

export const sides = [-1, 1];
export const metal = 6;
export const glow = 11;
export const iron = '#35363d';
export const coal = '#191c25';
export const steel = '#7d807e';
export const oxide = '#873939';
export const scarlet = '#c15341';
export const amber = '#ffa34b';
export const hot = '#ff6523';

export const ink = '#142034';
export const slate = '#30445a';
export const cobalt = '#295d90';
export const brass = '#e4ab45';
export const frost = '#8ce2fc';

/** Floor-standing bulkheads, casings and counters share a footprint with their collision. */
export function solid(mesh: DistrictMesh, x: number, z: number, w: number, h: number, depth: number, color: string) {
  mesh.box(x, h / 2, z, w, h, depth, color);
  mesh.block(x, z, w, depth);
}

export function perimeter(mesh: DistrictMesh, wall: string, edge: string, light: string) {
  solid(mesh, 0, 48, 22.4, 10, 0.4, wall);
  // From the yard the return gate reads as a single lit chevron over the court.
  mesh.box(0, 5.58, 8.88, 6.92, 1.72, 0.64, edge);
  for (const side of sides) {
    mesh.beam([0, 5.27, 9.23], [side * 1.31, 5.9, 9.23], 0.11, light, glow);
    mesh.box(3.16 * side, 2.83, 9.26, 0.11, 3.76, 0.067, light, glow);
    solid(mesh, 11 * side, 28, 0.4, 10, 40, wall);
    solid(mesh, 7 * side, 8.55, 8, 8, 1.1, wall);
    mesh.box(3.16 * side, 4.05, 8.62, 0.31, 8.1, 1.24, edge, metal);
    mesh.box(7 * side, 7.88, 8.64, 8, 0.31, 1.28, edge, metal);
    mesh.box(3.16 * side, 4.45, 7.98, 0.11, 4.96, 0.05, light, glow);
    mesh.box(5.38 * side, 4.03, 7.96, 3.4, 6.47, 0.13, edge);
    mesh.glyph(5.38 * side, 4.03, 7.865, 2.7);
    for (const z of [11, 19, 27, 35, 43]) {
      mesh.box(10.7 * side, 5.1, z, 0.27, 10.2, 0.48, edge, metal);
    }
  }
}
