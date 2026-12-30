import { atelier } from './atelier.ts';
// Counter-local -Z faces the square. The active layout is chosen by districts.
// The till, moving stock decals, walkable floor, street signs and clerk all
// use the same local datum as the merchandise.
import type { ShopDesign } from './marketPlan.ts';
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { streetCase, freightLock } from './marketService.ts';
import { finish } from './marketSigns.ts';
import { shopDoor as door, shopWidth as wall } from './marketPlan.ts';
import { shopFixtures } from './marketFixtures.ts';
import { sortingFloor } from './pawnWorks.ts';
import { shopRoof } from './marketRoofs.ts';
import type { City } from './raumData.ts';

const ceiling = { atelier: 4.17, black: 4.38, convenience: 3.95, tailor: 4.12 };
const inside = { atelier: '#708b85', black: '#754339', convenience: '#b2c7ba', tailor: '#774448' };
const brassPlate = '#bd8352',
  lamp = '#ffe9c1';
const back = 2.01;
const outside = wall + 0.19;
const depth = back - door;
const centre = (back + door) / 2;

// Keep the long walls continuous all the way to the counter. A separate
// collision volume follows each display, with no invisible wall at the entrance.
function structure(mesh: DistrictMesh, id: ShopDesign, high: number) {
  const [base, body, trim, light] = finish[id];
  mesh.block(0, (back + 0.15 - 0.52) / 2, 2 * outside, back + 0.15 + 0.52);
  mesh.box(0, high / 2, back - 0.085, outside * 2, high, 0.17, base, metal);
  mesh.box(0, high - 0.121, centre, 2 * outside, 0.24, depth, base, metal);
  mesh.box(0, 0.008, centre, 2 * wall, 0.016, depth, iron, metal);
  for (const side of sides) {
    const x = side * (wall + 0.095);
    const street = side === (id === 'convenience' ? -1 : 1);
    mesh.box(x, high / 2, centre, 0.19, high, depth, body, metal);
    mesh.block(x, centre, 0.19, depth);
    mesh.block(side * (wall - 0.294), -2.36, 0.59, 2.91);
    mesh.block(side * 1.93, door - 0.09, 1.05, 0.96);
    mesh.box(side * (wall - 0.03), 1.59, centre, 0.065, 3.08, depth - 0.13, inside[id], metal);
    // Service panels alternate recessed slats and the solid piers that carry the roof.
    for (let row = 0; row < 4; row++) {
      const z = door + 1.04 + row * 1.52;
      mesh.box(side * (outside + 0.01), 1.68, z, 0.038, 2.91, 1.34, base, metal);
      mesh.box(side * (outside + 0.042), 1.12, z, 0.054, 1.6, 1.18, body, metal);
      mesh.box(side * (outside + 0.083), 0.44, z, 0.051, 0.065, 1.12, trim);
      if (street && (row === 1 || row === 2)) streetCase(mesh, id, side * outside, z, row === 1);
      for (let i = 0; i < 5; i++)
        mesh.box(
          side * (outside + 0.063),
          2.12 + i * 0.173,
          z,
          0.073,
          0.087,
          1.14,
          i === 2 && row % 2 ? light : iron,
          i === 2 && row % 2 ? glow : metal,
        );
      mesh.box(side * outside, high / 2, z - 0.75, 0.231, high, 0.148, iron, metal);
    }
    mesh.box(side * outside, 0.15, centre, 0.24, 0.3, depth, coal);
    mesh.box(side * outside, high - 0.332, centre, 0.27, 0.146, depth, trim, metal);
    // The outer lane is the first view from Arrivals. The same painted
    // fascia faces incoming visitors here and at the main door.
    if (street) {
      const z = centre - 0.26;
      mesh.box(side * (outside + 0.134), 2.45, z, 0.144, 1.02, 4.67, body, metal);
      mesh.box(side * (outside + 0.22), 2.45, z, 0.057, 0.907, 4.536, base, metal);
      mesh.marketPanel('awning', 2.45, z, 4.386, 0.81, false, side * (outside + 0.256));
      mesh.box(side * (outside + 0.163), 3.018, z, 0.38, 0.128, 4.91, trim, metal);
      mesh.box(side * (outside + 0.254), 2.934, z, 0.186, 0.039, 4.74, light, glow);
      mesh.lamp(side * (outside + 0.731), 2.209, z, 2.85, light, 0.84);
      for (const end of sides) {
        mesh.box(side * (outside + 0.149), 1.56, z + end * 2.275, 0.126, 0.83, 0.147, body, metal);
        for (let i = 0; i < 3; i++)
          mesh.box(side * (outside + 0.22), 1.33 + i * 0.192, z + end * 2.275, 0.049, 0.099, 0.106, light, glow);
      }
    }
    // Low storage lockers behind the seller, a lightbox above each wall display.
    mesh.box(side * 2.02, 0.64, 0.897, 0.38, 1.28, 1.89, base, metal);
    mesh.box(side * 1.998, 2.921, -2.36, 0.447, 0.213, 3.12, base, metal);
    mesh.box(side * 1.908, 2.796, -2.36, 0.195, 0.048, 2.78, lamp, glow);
    mesh.box(side * 1.756, 2.927, -2.36, 0.062, 0.068, 2.84, light, glow);
    mesh.lamp(side * 1.19, 2.33, -2.39, 2.54, id === 'convenience' ? '#c5fff0' : '#ffe1bb', 0.87);
    mesh.box(side * 1.98, 1.93, 1.7, 0.119, 2.96, 0.127, trim, metal);
    mesh.box(side * 1.98, 2.15, 1.624, 0.059, 1.67, 0.046, light, glow);
  }
  till(mesh, id);
  // Light wells, exposed cross-beams and suspended stock rail.
  for (const z of [-4.18, -2.47, -0.81, 1.14]) {
    mesh.box(0, high - 0.36, z, 4.47, 0.28, 0.21, iron, metal);
    mesh.box(0, high - 0.524, z, 4.42, 0.069, 0.236, trim, metal);
    for (const side of sides) {
      const x = side * 1.98;
      mesh.beam([x, 2.99, z], [side * 1.45, high - 0.49, z], 0.164, body);
      mesh.box(side * 1.33, high - 0.58, z, 0.83, 0.06, 0.132, lamp, glow);
    }
  }
  for (const side of sides) {
    const x = side * 0.99;
    mesh.tube([x, 3.181, 0.25], [x, high - 0.21, 0.25], 0.034, steel, metal, 6);
  }
  mesh.box(0, 3.101, 0.25, 2.62, 0.188, 0.44, base, metal);
  mesh.box(0, 2.997, 0.25, 2.34, 0.051, 0.298, lamp, glow);
  mesh.box(0, 3.09, 0.013, 2.59, 0.043, 0.024, trim, metal);
}

function till(mesh: DistrictMesh, id: ShopDesign) {
  const [base, body, , light] = finish[id];
  // Repurpose the original sign artwork and deck case, including the live
  // uniform and banner samples updated by raumDraw.exhibit.
  mesh.box(0, 1.935, 1.812, 4.02, 2.37, 0.15, body, metal);
  mesh.marketPanel('back', 1.93, 1.73, 3.84, 2.2);
  mesh.box(0, 0.527, 0, 4.06, 1.054, 0.847, base, metal);
  mesh.box(0, 0.579, -0.437, 3.83, 0.79, 0.039, body, metal);
  mesh.marketPanel('counter', 0.58, -0.462, 3.749, 0.716);
  mesh.box(0, 0.128, -0.436, 4.11, 0.138, 0.071, iron, metal);
  mesh.box(0, 0.091, -0.478, 3.52, 0.029, 0.023, light, glow);
  // Warm key light for the clerk and a separate wash behind the samples.
  mesh.lamp(0, 2.4, -0.55, 3.03, '#ffe6c4', id === 'black' ? 0.56 : 1.07);
  mesh.lamp(0, 2.7, 1.17, 2.53, light, id === 'black' ? 0.32 : 0.75);
}
function pavement(mesh: DistrictMesh, id: ShopDesign) {
  const [base, body, trim, light] = finish[id];
  // Keep the interior atrium level with the pavement, including the threshold.
  for (let i = 0; i < 6; i++) {
    const z = -0.85 - i * 0.683;
    mesh.box(0, 0.019, z, 3.39, 0.01, 0.663, i % 2 ? base : iron, metal);
    for (const side of sides) {
      mesh.box(side * 1.29, 0.026, z, 0.39, 0.006, 0.614, body, metal);
      for (let j = -1; j < 2; j++) mesh.box(side * 1.29, 0.031, z + 0.15 * j, 0.3, 0.004, 0.052, coal, metal);
    }
  }
  for (const side of sides) {
    const x = side * 0.947;
    mesh.box(x, 0.027, -2.61, 0.053, 0.008, 4.12, trim, metal);
    mesh.box(x, 0.032, -1.13, 0.078, 0.005, 0.574, light, glow);
    mesh.box(side * 0.714, 0.014, door - 0.647, 0.414, 0.014, 1.264, base, metal);
    for (let j = 0; j < 5; j++) {
      const z = door - 0.2 - j * 0.218;
      mesh.box(side * 0.714, 0.025, z, 0.35, 0.008, 0.093, j === 0 ? light : trim, j === 0 ? glow : metal, side * 0.36);
    }
  }
  mesh.box(0, 0.028, door + 0.21, 2.992, 0.017, 0.148, steel, metal);
  if (id === 'black')
    for (let i = 0; i < 15; i++)
      mesh.box(-1.335 + i * 0.19, 0.038, door + 0.21, 0.096, 0.006, 0.149, i % 2 ? brass : coal, metal, 0.44);
  if (id === 'tailor')
    for (let i = 0; i < 4; i++) mesh.box(0, 0.027, -1.41 - i * 0.77, 0.18, 0.006, 0.18, brassPlate, metal, Math.PI / 4);
}

function entrance(mesh: DistrictMesh, id: ShopDesign, high: number) {
  const [base, body, trim, accent] = finish[id];
  const lintel = high - 1.13;
  const edge = id === 'tailor' ? brassPlate : id === 'convenience' ? inside.convenience : trim;
  for (const side of sides) {
    const x = side * 1.94;
    mesh.box(x, high / 2, -0.302, 0.91, high, 0.604, base, metal);
    mesh.box(x, 1.394, -0.644, 0.789, 2.788, 0.141, body, metal);
    mesh.box(x, 0.339, -0.757, 0.905, 0.653, 0.226, iron, metal);
    mesh.box(x, 0.63, -0.882, 0.838, 0.094, 0.077, edge, metal);
    mesh.box(x, 1.64, -0.735, 0.572, 1.7, 0.051, base, metal);
    for (const edgeSign of sides) {
      mesh.box(x + edgeSign * 0.318, 1.677, -0.768, 0.072, 1.979, 0.088, edge, metal);
      mesh.box(x + edgeSign * 0.157, 1.59, -0.802, 0.043, 1.184, 0.044, accent, glow);
    }
    for (const y of [0.856, 2.39]) mesh.box(x, y, -0.795, 0.55, 0.113, 0.072, trim, metal);
    // A forked support connects each upright to the overhanging sign case.
    mesh.beam([x, 2.361, -0.663], [x, lintel + 0.169, -1.091], 0.171, steel);
    mesh.box(side * 1.479, lintel / 2, -0.332, 0.093, lintel, 0.511, edge, metal);
    mesh.box(side * 1.407, lintel / 2, -0.559, 0.044, lintel - 0.185, 0.063, accent, glow);
    if (id === 'black') {
      for (let i = 0; i < 7; i++) mesh.box(x, 1.015 + i * 0.183, -0.849, 0.438, 0.081, 0.047, iron, metal, 0);
      mesh.beam([side * 1.46, 2.22, -0.39], [side * 0.809, lintel, -0.39], 0.247, body);
      mesh.beam([side * 1.46, 2.22, -0.534], [side * 0.809, lintel, -0.534], 0.087, trim);
    } else if (id === 'convenience') {
      mesh.box(x, 1.64, -0.837, 0.477, 0.17, 0.07, accent, glow);
      mesh.box(x, 1.64, -0.837, 0.17, 0.477, 0.07, accent, glow);
    } else {
      mesh.tube([x, 1.63, -0.783], [x, 1.63, -0.948], 0.253, brassPlate, metal, 10);
      mesh.tube([x, 1.63, -0.947], [x, 1.63, -0.965], 0.196, coal, metal, 10);
      mesh.box(x, 1.63, -0.981, 0.242, 0.033, 0.025, accent, glow, 0.05);
      for (let j = 0; j < 3; j++) mesh.box(x, 0.218 + j * 0.104, -0.882, 0.63, 0.054, 0.055, brassPlate, metal);
    }
  }
  mesh.box(0, lintel + 0.566, -0.537, 4.86, 1.132, 1.326, base, metal);
  mesh.box(0, high - 0.446, -1.21, 4.802, 0.94, 0.082, edge, metal);
  mesh.marketPanel('awning', high - 0.46, -1.264, 4.627, 0.855);
  mesh.box(0, high + 0.06, -0.56, 4.978, 0.164, 1.542, body, metal);
  mesh.box(0, lintel + 0.05, -1.219, 4.91, 0.169, 0.147, body, metal);
  mesh.box(0, lintel - 0.042, -0.982, 2.624, 0.061, 0.223, lamp, glow);
  mesh.lamp(0, lintel - 0.223, -1.173, 3.085, accent, 0.91);
  // A projecting roof, not a wall, covers the open passage between the shops.
  mesh.box(0, high + 0.159, 0.647, 4.923, 0.124, 1.57, base, metal);
}

function service(mesh: DistrictMesh, id: ShopDesign) {
  const [base, body, trim, light] = finish[id];
  mesh.box(0, 1.345, back + 0.02, 2.4, 2.662, 0.09, iron, metal);
  for (const side of sides) {
    mesh.box(1.228 * side, 1.41, back + 0.075, 0.19, 2.82, 0.154, body, metal);
    mesh.box(0.87 * side, 1.414, back + 0.094, 0.113, 1.527, 0.064, trim, metal);
    mesh.box(0.872 * side, 1.941, back + 0.128, 0.066, 0.303, 0.02, light, glow);
    for (let i = 0; i < 8; i++)
      mesh.box(side * 1.784, 0.476 + i * 0.239, back + 0.043, 0.622, 0.109, 0.093, body, metal);
  }
  for (let i = 0; i < 14; i++) mesh.box(0, 0.118 + i * 0.178, back + 0.081, 1.522, 0.124, 0.061, base, metal);
  freightLock(mesh, id, back);
  mesh.box(0, 3.09, back + 0.055, 3.63, 0.785, 0.159, iron, metal);
  mesh.marketPanel('awning', 3.092, back + 0.149, 3.45, 0.64, true);
  mesh.lamp(0, 2.92, back + 0.391, 2.1, light, 0.84);
}
export function marketFront(city: City, mesh: DistrictMesh, id: ShopDesign) {
  const high = ceiling[id];
  if (id === 'atelier') {
    pavement(mesh, id);
    till(mesh, id);
    shopFixtures(mesh, id, wall);
    atelier(city, mesh);
    return;
  }
  structure(mesh, id, high);
  pavement(mesh, id);
  shopFixtures(mesh, id, wall);
  service(mesh, id);
  if (id === 'tailor') sortingFloor(mesh, high);
  mesh.atDepth(door + 0.36, () => {
    entrance(mesh, id, high);
    shopRoof(city, mesh, id, high);
  });
}
