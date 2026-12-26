import type { DistrictMesh } from './districtMesh.ts';
import { sides, metal, glow, coal, steel, brass, ink, scarlet, cobalt, frost } from './industrialFrame.ts';
import type { City } from './raumData.ts';
import { warm, iron, violet } from './terraceFrame.ts';

interface Palette {
  trim: string;
  light: string;
}

// The back of each seat faces the existing railing. Leave a second walking lane on that side.
function seat(mesh: DistrictMesh, out: number, { trim, light }: Palette) {
  const x = 6.32 * out;
  mesh.block(x, -11, 0.82, 2.89);
  mesh.box(x, 0.33, -11, 0.74, 0.12, 2.78, iron, metal);
  mesh.box(x - 0.377 * out, 0.33, -11, 0.018, 0.033, 1.97, light, glow);
  for (const end of sides) {
    const z = -11 + end * 1.17;
    mesh.box(x, 0.15, z, 0.68, 0.3, 0.18, coal, metal);
    mesh.box(x, 0.066, z, 0.77, 0.11, 0.25, steel, metal);
    mesh.beam([x + 0.23 * out, 0.34, z], [x + 0.36 * out, 0.99, z], 0.09, trim);
    mesh.box(x - 0.25 * out, 0.52, z, 0.065, 0.32, 0.084, steel, metal);
    mesh.box(x + 0.01 * out, 0.679, z, 0.63, 0.07, 0.115, trim, metal);
  }
  // Align the slats with the rake of the rear uprights.
  for (let i = 0; i < 4; i++) {
    mesh.box(x + out * (i * 0.157 - 0.305), 0.43, -11, 0.145, 0.077, 2.85, '#89614b', 2);
    mesh.box(x + out * (i * 0.024 + 0.194), 0.557 + i * 0.121, -11, 0.076, 0.102, 2.85, '#705143', 2);
  }
}

function beacon(mesh: DistrictMesh, x: number, z: number, { trim, light }: Palette) {
  mesh.block(x, z, 0.36, 0.36);
  mesh.box(x, 0.085, z, 0.36, 0.17, 0.36, coal, metal);
  mesh.box(x, 0.46, z, 0.237, 0.61, 0.237, trim, metal);
  mesh.box(x, 0.797, z, 0.303, 0.072, 0.303, steel, metal);
  mesh.box(x, 0.97, z, 0.206, 0.28, 0.206, warm, glow);
  mesh.box(x, 1.12, z, 0.282, 0.066, 0.282, coal, metal);
  mesh.box(x, 1.17, z, 0.202, 0.04, 0.202, light, glow);
  for (const side of sides) mesh.box(x + side * 0.119, 0.97, z, 0.028, 0.29, 0.05, iron, metal);
  mesh.lamp(x, 0.98, z, 3.4, warm, 0.86);
}

// The pumps feed two beds through brass elbows. The return gauge faces the court.
function pump(mesh: DistrictMesh, x: number, z: number) {
  mesh.block(x, z, 1.28, 1.37);
  const dir = Math.sign(x);
  mesh.tube([x, 0, z], [x, 0.22, z], 0.64, ink);
  mesh.tube([x, 0.22, z], [x, 0.97, z], 0.48, cobalt, 1);
  mesh.tube([x, 0.95, z], [x, 1.13, z], 0.52, ink);
  mesh.tube([x, 1.13, z], [x, 1.24, z], 0.31, brass);
  mesh.tube([x, 1.24, z], [x, 1.34, z], 0.16, frost, glow);
  mesh.box(x - dir * 0.49, 0.6, z, 0.101, 0.63, 0.23, ink, metal);
  for (let i = 0; i < 5; i++)
    mesh.box(x - dir * 0.55, 0.39 + 0.1 * i, z, 0.033, 0.057, 0.14, i === 4 ? steel : frost, i === 4 ? metal : glow);
  for (const side of sides) {
    const end = z + side * 0.91;
    mesh.tube([x, 0.85, z + side * 0.42], [x, 0.85, end], 0.086, brass);
    mesh.tube([x, 0.85, end], [x, 0.5, end], 0.086, brass);
    mesh.tube([x, 0.75, end], [x, 0.95, end], 0.112, steel);
  }
}

// A pair of fixed observation glasses looks out across the estuary.
export function lookout(mesh: DistrictMesh, x: number, z: number) {
  const dir = Math.sign(x);
  mesh.block(x, z, 1.04, 0.91);
  mesh.tube([x, 0, z], [x, 0.12, z], 0.44, iron);
  mesh.tube([x, 0.12, z], [x, 1.18, z], 0.142, violet, 1);
  mesh.tube([x, 1.05, z], [x, 1.22, z], 0.219, steel);
  mesh.box(x, 1.31, z, 0.36, 0.28, 0.55, coal, metal);
  for (const side of sides) {
    const lensZ = z + side * 0.103;
    mesh.beam([x, 0.74, z], [x, 0.11, z + 0.349 * side], 0.078, steel);
    mesh.tube([x, 1.36, lensZ], [x - dir * 0.431, 1.34, lensZ], 0.064, steel);
    mesh.tube([x - dir * 0.39, 1.34, lensZ], [x - dir * 0.494, 1.34, lensZ], 0.087, coal);
    mesh.tube([x, 1.36, lensZ], [x + dir * 0.394, 1.38, lensZ], 0.102, violet, 1);
    mesh.tube([x + dir * 0.367, 1.38, lensZ], [x + dir * 0.459, 1.38, lensZ], 0.108, brass);
    mesh.tube([x + dir * 0.458, 1.38, lensZ], [x + dir * 0.473, 1.38, lensZ], 0.083, ink);
  }
}

export function promenade(city: City, mesh: DistrictMesh, index: number, palette: Palette) {
  const out = index === 0 || index === 3 ? -1 : 1;
  const { trim, light } = palette;
  seat(mesh, out, palette);
  // Extend the same planted trays used in the city. The plant cards handle sway,
  // distance clipping and the sapling's projected shadow in the regular pass.
  function bed(offset: number, z: number, length: number, top: number, flower: string) {
    const x = out * offset;
    mesh.block(x, z, 1.28, length);
    mesh.box(x, 0.081, z, 1.09, 0.162, length - 0.19, coal, metal);
    mesh.box(x, top / 2 + 0.05, z, 1.2, top - 0.12, length - 0.1, iron);
    mesh.box(x, top - 0.053, z, 1.28, 0.11, length, trim, metal);
    mesh.box(x, top + 0.005, z, 1.09, 0.026, length - 0.21, '#403632', 4);
    for (const side of sides) {
      mesh.box(x + side * 0.606, 0.218, z, 0.018, 0.036, length - 0.38, light, glow);
      mesh.box(x, top * 0.5, z + side * (length / 2 - 0.056), 0.54, top - 0.24, 0.093, trim, metal);
    }
    const clumps = Math.ceil(length / 0.38);
    for (let i = 0; i < clumps; i++) {
      // Stagger the short inner row against taller blooms. Keep the two roots inside the soil even at the ends.
      const phase = z + i * 2.17 + index;
      const along = z + ((i + 0.5) / clumps - 0.5) * (length - 0.27) + 0.055 * Math.cos(phase);
      const h = 0.49 + 0.13 * Math.sin(i * 1.9 + offset);
      city.flora.push([
        ...mesh.world(x - out * (0.23 + 0.07 * Math.sin(phase)), top, along),
        0.39 + 0.53 * h,
        h,
        'fern.' + ((i + index) % 4),
      ]);
      city.flora.push([
        ...mesh.world(x + out * (0.16 + 0.09 * Math.cos(phase)), top, along + 0.089),
        0.8 + 0.08 * Math.sin(phase),
        0.68 + 0.16 * Math.cos(phase * 0.56),
        flower + '.' + ((i + 2 + index) % 4),
      ]);
      // Short chips interrupt the exposed soil at the inner edge. Half their height is buried in the bed.
      const chip = x - out * (0.413 + 0.049 * Math.sin(phase * 1.77));
      const size = 0.054 + 0.016 * Math.cos(phase * 1.23);
      mesh.box(chip, top + 0.018, along, size, size * 0.53, size * 1.72, i % 3 ? '#655044' : '#936e4f', 4, phase);
    }
  }
  switch (index) {
    case 0:
      // Forged trellises echo the ribs on the Cinder Ward presses.
      bed(6.17, -15.8, 3.75, 0.46, 'amber');
      for (let i = 0; i < 4; i++) {
        const z = -17.19 + i * 0.92;
        for (const side of sides) {
          mesh.beam([out * 6.17 + side * 0.564, 0.45, z], [out * 6.17 + side * 0.28, 1.36, z], 0.073, scarlet);
        }
        mesh.box(out * 6.17, 1.36, z, 0.62, 0.079, 0.082, iron, metal);
        mesh.box(out * 6.17, 1.315, z, 0.43, 0.025, 0.064, light, glow);
      }
      bed(7.05, -6.32, 3.12, 0.59, 'leaf');
      beacon(mesh, out * 6.04, -5.03, palette);
      break;
    case 1:
      bed(6.51, -16.1, 3.07, 0.54, 'palm');
      beacon(mesh, out * 6.51, -14.24, palette);
      pump(mesh, out * 6.25, -5.85);
      for (const side of sides) bed(6.25, -5.85 + side * 1.29, 1.21, 0.5, 'leaf');
      break;
    case 2: {
      const planter = 6.15,
        rim = 0.59;
      bed(planter, -6.42, 3.88, rim, 'mallow');
      bed(6.88, -15.49, 2.34, 0.49, 'leaf');
      const height = 3.27;
      city.flora.push([...mesh.world(out * 6.88, 0.491, -15.49), (height * 212) / 192, height, 'copper.2']);
      for (let i = 0; i < 6; i++) {
        const h = 0.44 + 0.11 * Math.sin(i * 3.74);
        const anchor = mesh.world(out * (planter - 0.644), rim - h, -8.03 + i * 0.64);
        city.flora.push([...anchor, 0.69 * h, h, 'trailing.' + (i % 4), Math.PI / 2]);
      }
      beacon(mesh, out * 6.88, -17.16, palette);
      break;
    }
    case 3:
      bed(6.19, -14.9, 2.43, 0.59, 'mallow');
      bed(6.93, -4.58, 2.26, 0.41, 'palm');
      beacon(mesh, out * 6.19, -16.44, palette);
      lookout(mesh, out * 8.24, -7.95);
      break;
  }
}
