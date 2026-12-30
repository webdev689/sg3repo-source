import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { shopLane, shopDoor, shopDesk } from './marketPlan.ts';
import { finish } from './marketSigns.ts';
import type { City } from './raumData.ts';
import type { V } from './raumPath.ts';

function planters(city: City, mesh: DistrictMesh, high: number, centre: number) {
  const [, green, trim] = finish.atelier;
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
function mast(mesh: DistrictMesh, high: number) {
  // One outrigger per building supports the retained string of plaza lights.
  const x = shopLane - 4.92,
    y = 7.43,
    z = 12.321 - (shopDesk + shopDoor + 0.36);
  const [, body, trim, light] = finish.atelier;
  const post = -2.13;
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
export function shopRoof(city: City, mesh: DistrictMesh, high: number) {
  mesh.atDepth(-shopDoor - 0.36, () => cableSupports(mesh));
  mast(mesh, 3.25);
  planters(city, mesh, high, 1.63);
}
