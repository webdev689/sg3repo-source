import type { ShopDesign } from './marketPlan.ts';
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { shopLane, shopDoor, shopDesk } from './marketPlan.ts';
import { finish } from './marketSigns.ts';
import type { City } from './raumData.ts';
import type { V } from './raumPath.ts';

const ivory = '#f5ebd5',
  enamel = '#a3c7b4',
  rubber = '#141920';
function freight(city: City, mesh: DistrictMesh, high: number) {
  const [base, red, trim, amber] = finish.black;
  // Hood with a safety-striped end and moving exhaust from the original vent track.
  const vent: V = [-1.25, high + 0.902, -0.47];
  mesh.box(vent[0], high + 0.695, vent[2], 0.69, 0.3, 0.56, iron, metal);
  for (let j = 0; j < 3; j++) mesh.box(vent[0], high + 0.61 + j * 0.087, -0.76, 0.57, 0.036, 0.049, rubber);
  mesh.tube([vent[0], high + 0.82, vent[2]], vent, 0.157, coal, metal, 8);
  for (const mover of city.movers) {
    if (mover.name !== 'market.steam') continue;
    const [a, b] = mover.pts;
    const centre = mesh.world(...vent);
    const delta = [centre[0] - a![0], centre[1] - a![1], centre[2] - (a![2] + b![2]) * 0.5];
    for (const point of mover.pts) for (let axis = 0; axis < 3; axis++) point[axis]! += delta[axis]!;
  }

  // Lockbox with reinforced corners, carry handle and lit centre clasp.
  mesh.box(0.47, high + 0.73, -1.08, 1.81, 1.48, 0.33, coal, metal);
  mesh.box(0.47, high + 0.73, -1.27, 1.67, 1.36, 0.1, red, metal);
  mesh.box(0.47, high + 0.73, -1.34, 1.55, 1.26, 0.08, base, metal);
  const z = -1.41;
  mesh.box(0.47, high + 0.61, z, 1.17, 0.72, 0.062, amber, glow);
  mesh.box(0.47, high + 0.57, z - 0.04, 1.23, 0.091, 0.026, base, metal);
  for (const x of [0.15, 0.79]) {
    mesh.box(x, high + 0.61, z - 0.04, 0.082, 0.777, 0.03, base, metal);
    mesh.box(x, high + 1.053, z, 0.084, 0.24, 0.056, amber, glow);
  }
  mesh.box(0.47, high + 1.17, z, 0.72, 0.074, 0.059, amber, glow);
  mesh.box(0.47, high + 0.57, z - 0.06, 0.225, 0.224, 0.08, trim, glow);
  // Suspended insulated trunk and two heat chimneys.
  for (const side of sides) {
    const x = side * 1.54,
      top = high + (side > 0 ? 2.47 : 1.78);
    mesh.tube([x, high, -0.12], [x, top, -0.12], 0.289, iron, metal, 10);
    for (const delta of [0.09, 0.22, 0.6])
      mesh.tube(
        [x, top - delta, -0.12],
        [x, top - delta - 0.078, -0.12],
        0.315,
        delta === 0.22 ? trim : steel,
        metal,
        10,
      );
    mesh.tube([x, top + 0.01, -0.12], [x, top + 0.106, -0.12], 0.357, coal, metal, 10);
  }
  mesh.box(0, high + 0.14, -0.42, 4.61, 0.28, 1.35, red, metal);
  mesh.box(0, high + 0.22, -1.109, 4.54, 0.082, 0.048, trim, metal);
}
function greenhouse(city: City, mesh: DistrictMesh, high: number, id: 'convenience') {
  const [, green, , mint] = finish[id];
  mesh.box(0, high + 0.181, -0.595, 4.05, 0.336, 1.23, enamel, metal);
  mesh.box(0, high + 0.211, -1.224, 4.06, 0.065, 0.038, green);
  mesh.box(0, high + 0.353, -0.61, 4.112, 0.071, 1.283, green, metal);
  planters(city, mesh, high, id, 1.28);
  // Scalloped drop edge with individual stripes above the service opening.
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.303;
    const shade = i % 2 ? green : ivory;
    mesh.box(x, high - 0.858, -1.085, 0.3, 0.107, 0.107, shade, 2);
    mesh.box(x, high - 0.934, -1.079, 0.236, 0.052, 0.092, shade, 2);
  }
  const y = high + 0.929;
  for (const i of [0, 1]) {
    const inner = i === 1;
    const arm = inner ? 0.356 : 0.523,
      span = inner ? 1.091 : 1.259;
    const z = inner ? -1.226 : -0.964;
    mesh.box(0, y, z, span, arm, inner ? 0.065 : 0.497, inner ? mint : green, inner ? glow : metal);
    mesh.box(0, y, z, arm, span, inner ? 0.065 : 0.497, inner ? mint : green, inner ? glow : metal);
  }
  for (const side of sides) mesh.box(side * 0.153, high + 0.521, -0.94, 0.073, 0.395, 0.158, steel, metal);
}

function planters(city: City, mesh: DistrictMesh, high: number, id: 'convenience' | 'atelier', centre: number) {
  const [, green, trim] = finish[id];
  for (const side of sides) {
    mesh.box(centre * side, high + 0.451, -0.636, 1.37, 0.224, 0.783, green);
    mesh.box(centre * side, high + 0.57, -0.636, 1.39, 0.067, 0.81, trim, metal);
    const rim = high + 0.6035;
    mesh.box(centre * side, rim, -0.636, 1.28, 0.026, 0.69, '#45382f', 4);
    for (let j = 0; j < 4; j++) {
      const along = (centre - 0.485 + j * 0.31) * side;
      const h = 0.456 + Math.sin(8.87 * j + side) * 0.124;
      city.flora.push([...mesh.world(along, rim, -0.69 + 0.114 * Math.sin(j * 2.97 + side)), 0.694, h, 'fern.' + j]);
      if (j % 2) {
        const drop = 0.41 + 0.067 * Math.sin(j * 3.74 + side);
        city.flora.push([
          ...mesh.world(along, rim - drop, -1.045),
          0.69 * drop,
          drop,
          'trailing.' + ((side + 1 + j) % 4),
          Math.PI / 2,
        ]);
      }
    }
  }
  // Return the irrigation cards to their original local lanes, now on the roof.
  mesh.tube([-centre - 0.543, high + 0.58, -0.777], [-centre - 0.543, high + 1, -0.777], 0.043, steel);
  mesh.tube([-centre - 0.546, high + 1, -0.777], [-centre + 0.539, high + 1, -0.777], 0.038, steel);
  let tap = 0;
  for (const mover of city.movers) {
    if (mover.name !== 'market.spray') continue;
    const x = -centre - 0.36 + tap++ * 0.391;
    mesh.box(x, high + 0.951, -0.777, 0.094, 0.086, 0.093, brass);
    const anchor = mesh.world(x, high + 0.817, -0.777);
    const first = mover.pts[0]!;
    const shift: V = [anchor[0] - first[0], anchor[1] - first[1], anchor[2] - first[2] + 0.026];
    for (const point of mover.pts) for (let axis = 0; axis < 3; axis++) point[axis]! += shift[axis]!;
  }
}
// The salvage exchange has a copper sawtooth roof and a working balance motif.
// Its tied chains follow the shape of the scale shown in the Court directory.
function exchange(mesh: DistrictMesh, high: number) {
  const [plum, damson, rose, honey] = finish.tailor;
  const copper = '#bc7348';
  for (const side of sides) {
    const edge = side * 2.43;
    mesh.sheet(
      [0, high + 1.75, -1.14],
      [edge, high + 0.29, -1.14],
      [edge, high + 0.29, 4.2],
      [0, high + 1.75, 4.2],
      damson,
      metal,
    );
    mesh.sheet([0, high + 1.75, -1.14], [edge, high + 0.29, -1.14], [edge, high, -1.14], [0, high, -1.14], plum, metal);
    mesh.beam([edge, high + 0.29, -1.18], [0, high + 1.75, -1.18], 0.145, copper);
    for (let i = 0; i <= 5; i++) mesh.beam([edge, high + 0.29, i - 1.05], [0, high + 1.75, i - 1.05], 0.085, rose);
    mesh.box(edge * 0.71, high + 0.17, -1.2, 1.23, 0.068, 0.06, copper, metal);
  }
  const y = high + 0.825,
    z = -1.445;
  mesh.tube([0, y, -1.14], [0, y, z + 0.064], 0.81, copper, metal, 12);
  mesh.tube([0, y, z + 0.068], [0, y, z + 0.021], 0.74, plum, metal, 12);
  mesh.box(0, y, z, 0.07, 1.04, 0.045, honey, glow);
  mesh.box(0, y - 0.45, z, 0.59, 0.072, 0.05, honey, glow);
  mesh.box(0, y + 0.25, z, 1.11, 0.066, 0.05, honey, glow);
  mesh.tube([0, y + 0.29, z], [0, y + 0.29, z - 0.07], 0.114, brass, glow);
  for (const side of sides) {
    const x = 0.42 * side;
    for (const sign of sides) mesh.beam([x, y + 0.26, z], [x + sign * 0.203, y - 0.139, z], 0.036, honey, glow);
    mesh.sheet(
      [x - 0.235, y - 0.143, z],
      [x + 0.235, y - 0.143, z],
      [x + 0.11, y - 0.28, z],
      [x - 0.11, y - 0.28, z],
      honey,
      glow,
    );
  }
}
function mast(mesh: DistrictMesh, id: ShopDesign, high: number, side: number, offset: number) {
  // One outrigger per building supports the retained string of plaza lights.
  const x = offset + side * (4.92 - shopLane),
    y = 7.43,
    z = 12.321 - (shopDesk + shopDoor + 0.36);
  const [, body, trim, light] = finish[id];
  const post = offset + side * 2.13;
  mesh.box(post, (high + y) / 2, 0.51, 0.152, y - high + 0.25, 0.188, iron, metal);
  mesh.box(post, high + 0.184, 0.51, 0.299, 0.539, 0.316, body, metal);
  mesh.beam([post, y, 0.51], [x, y, z], 0.13, steel);
  mesh.beam([post, y - 1.035, 0.51], [x, y, z + 0.146], 0.084, iron);
  mesh.box(post, y + 0.047, 0.51, 0.224, 0.195, 0.217, trim, metal);
  mesh.box(x, y, z, 0.208, 0.224, 0.196, coal, metal);
  mesh.box(x, y - 0.137, z, 0.126, 0.062, 0.129, light, glow);
}
function cableSupports(mesh: DistrictMesh) {
  // Three corners no longer have shop roofs. Anchor each festoon end to the existing pier.
  for (const [x, z] of [
    [shopLane + 4.92, -6.039],
    [shopLane + 4.92, -30.681],
    [shopLane - 4.92, -30.681],
  ] as const) {
    const post = shopLane + Math.sign(x - shopLane) * 4.78;
    const west = z > -shopDesk;
    const anchor = (west ? 23.43 : -23.43) - shopDesk;
    mesh.beam([post, 4.5, anchor], [x, 7.43, z], 0.074, steel);
    mesh.beam([post, 7.43, anchor], [x, 7.43, z], 0.076, iron);
    mesh.beam([post, 3.86, anchor], [post, 7.43, anchor], 0.134, iron);
    mesh.box(x, 7.43, z, 0.208, 0.224, 0.196, coal, metal);
  }
}
export function shopRoof(city: City, mesh: DistrictMesh, id: ShopDesign, high: number) {
  if (id === 'atelier') {
    mesh.atDepth(-shopDoor - 0.36, () => cableSupports(mesh));
    mast(mesh, id, 3.25, -1, 0);
    planters(city, mesh, high, id, 1.63);
    return;
  }
  mast(mesh, id, high, id === 'convenience' ? -1 : 1, 0);
  if (id === 'tailor') mast(mesh, id, high, -1, -2 * shopLane);
  switch (id) {
    case 'black':
      freight(city, mesh, high);
      break;
    case 'convenience':
      greenhouse(city, mesh, high, id);
      break;
    case 'tailor':
      exchange(mesh, high);
      break;
  }
}
