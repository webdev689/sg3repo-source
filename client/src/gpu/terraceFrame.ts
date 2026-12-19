import type { DistrictMesh } from './districtMesh.ts';

export const sides = [-1, 1];
export const iron = '#353942',
  night = '#181a22',
  brass = '#b99459',
  frost = '#c0c7d0',
  warm = '#ffdda3';
export const pine = '#0a3d24',
  garden = '#17693e',
  wheat = '#ceb78d',
  mint = '#9cf7ba';
export const violet = '#675284',
  dusk = '#342c52',
  pulse = '#d1acff',
  steel = '#565b63';

export function enclosure(mesh: DistrictMesh, wall: string, trim: string, height: number) {
  for (const side of sides) {
    mesh.box(11.2 * side, height / 2, 28, 0.4, height, 40, wall);
    mesh.block(11.2 * side, 28, 0.4, 40);
    mesh.box(7.2 * side, 4, 8.6, 7.6, 8, 1.2, wall);
    mesh.block(7 * side, 8.6, 8, 1.2);
    mesh.box(7 * side, 8.11, 8.6, 8.08, 0.22, 1.39, trim, 6);
    mesh.box(3.2 * side, 4, 8.6, 0.4, 8, 1.3, trim, 6);
    mesh.box(3.2 * side, 4.9, 7.93, 0.12, 4, 0.05, warm, 11);
    mesh.box(6 * side, 4, 7.93, 3, 6, 0.12, trim);
    mesh.glyph(6 * side, 4, 7.85, 2.4);
  }
  mesh.box(0, height * 0.5, 48.2, 22.8, height, 0.4, wall);
  mesh.block(0, 48.2, 22.8, 0.4);
}
