import { atelier } from './atelier.ts';
// Counter-local -Z faces the square. The active layout is chosen by districts.
// The till, moving stock decals, walkable floor, street signs and clerk all
// use the same local datum as the merchandise.
import type { DistrictMesh } from './districtMesh.ts';
import { coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { finish } from './marketSigns.ts';
import { shopDoor as door } from './marketPlan.ts';
import { shopFixtures } from './marketFixtures.ts';
import type { City } from './raumData.ts';

function till(mesh: DistrictMesh) {
  const [base, body, , light] = finish.atelier;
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
  mesh.lamp(0, 2.4, -0.55, 3.03, '#ffe6c4', 1.07);
  mesh.lamp(0, 2.7, 1.17, 2.53, light, 0.75);
}
function pavement(mesh: DistrictMesh) {
  const [base, body, trim, light] = finish.atelier;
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
}

export function marketFront(city: City, mesh: DistrictMesh) {
  pavement(mesh);
  till(mesh);
  shopFixtures(mesh);
  atelier(city, mesh);
}
