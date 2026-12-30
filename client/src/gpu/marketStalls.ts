// Market worktops face the memorial. Local X goes across the shop, Z toward its back wall.
import type { DistrictMesh } from './districtMesh.ts';
import { finish } from './marketSigns.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';

const ivory = '#fce7b2';
function casework(mesh: DistrictMesh, x: number, y: number, width: number, trim: string) {
  mesh.box(x, y + 0.1, 0, width, 0.2, 0.56, coal, metal);
  mesh.box(x, y + 0.18, 0, width + 0.012, 0.035, 0.58, trim, metal);
  for (const edge of sides) {
    mesh.box(x + edge * (width / 2 - 0.06), y + 0.1, -0.296, 0.054, 0.17, 0.04, steel);
    mesh.box(x + edge * 0.085, y + 0.083, -0.293, 0.03, 0.09, 0.041, iron);
  }
  mesh.box(x, y + 0.11, -0.314, 0.18, 0.03, 0.028, steel);
}

function atelier(mesh: DistrictMesh) {
  const [, body, trim, light] = finish.atelier;
  const dyes = ['#a5535b', '#e6af69', '#71a3a9', '#558473', '#b78ca9'];
  for (const side of sides) {
    // Leave a 1.7 m gap between the cases so neither obscures the changing
    // samples at the guide’s arrival distance from the counter.
    const x = side * 1.364;
    casework(mesh, x, 1.079, 1.012, trim);
    if (side < 0) {
      // Bolt samples bound in the same paper as the hanging display.
      for (const [n, tint] of dyes.entries()) {
        const centre = x + (n - 2) * 0.201;
        const h = n % 2 ? 1.551 : 1.484;
        mesh.tube([centre, 1.28, 0], [centre, h, 0], 0.096, tint, 2);
        mesh.tube([centre, 1.329, 0], [centre, 1.381, 0], 0.098, ivory, 2);
        mesh.tube([centre, h, 0], [centre, h + 0.012, 0], 0.049, coal);
        mesh.tube([centre, h - 0.024, 0], [centre, h - 0.012, 0], 0.097, trim, metal, 8);
        mesh.box(centre, 1.355, -0.101, 0.077, 0.022, 0.009, body);
        mesh.box(centre - 0.019, 1.355, -0.108, 0.011, 0.02, 0.006, brass);
      }
    } else {
      // Three badge boxes, each with an upright mount and a brass fastener.
      for (const n of [-1, 0, 1]) {
        const centre = x + n * 0.328;
        mesh.box(centre, 1.324, 0, 0.291, 0.089, 0.344, body, metal);
        mesh.box(centre, 1.437, 0.139, 0.291, 0.311, 0.058, trim, metal);
        mesh.box(centre, 1.455, 0.104, 0.241, 0.221, 0.024, n ? '#452433' : coal);
        mesh.box(centre, 1.371, -0.044, 0.248, 0.014, 0.212, n ? '#723745' : '#27535a', 2);
        for (const side of sides) {
          mesh.box(
            centre + side * 0.059,
            1.383,
            -0.015,
            0.056,
            0.012,
            0.168,
            n ? '#d58d57' : '#78c5b5',
            2,
            -side * 0.3,
          );
        }
        mesh.tube([centre, 1.46, 0.092], [centre, 1.46, 0.03], 0.083, n ? brass : light, n ? metal : glow, 6);
        for (const sign of sides)
          for (const end of sides) {
            mesh.beam(
              [centre, 1.46 + sign * 0.067, 0.022],
              [centre + end * 0.043, 1.46, 0.022],
              0.012,
              n ? coal : body,
            );
          }
        mesh.box(centre, 1.46, 0.016, 0.012, 0.041, 0.014, n ? ivory : trim, metal);
        mesh.box(centre, 1.326, -0.178, 0.089, 0.052, 0.019, brass, metal);
      }
    }
  }
}

export function furnishCounter(mesh: DistrictMesh) {
  const [base, , trim, accent] = finish.atelier;
  const surface = '#596e71';
  mesh.box(0, 1.065, -0.015, 3.874, 0.026, 0.921, surface, metal);
  mesh.box(0, 1.024, -0.478, 3.85, 0.092, 0.019, surface, metal);
  mesh.box(0, 0.975, -0.495, 3.788, 0.025, 0.024, trim, metal);
  atelier(mesh);
  // Keep the counter centre clear for the clerk, with both wings lit separately.
  for (const side of sides) {
    const x = side * 1.84;
    mesh.box(x, 0.61, -0.46, 0.07, 0.68, 0.038, trim, metal);
    mesh.box(x, 0.89, -0.48, 0.06, 0.085, 0.027, accent, glow);
  }
  // At the shared pickup point, a receipt on a low enamel weigh plate.
  mesh.box(0, 1.089, -0.105, 0.56, 0.036, 0.39, iron, metal);
  mesh.box(0, 1.112, -0.13, 0.405, 0.01, 0.266, base);
  mesh.box(0.14, 1.121, -0.13, 0.063, 0.012, 0.2, accent, glow);
  for (let j = 0; j < 3; j++) mesh.box(-0.061, 1.122, -0.2 + 0.068 * j, 0.19, 0.012, 0.014, trim, glow);
}
