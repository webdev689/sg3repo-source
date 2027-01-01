// Aboard the frigate the player can see the same formation that passes
// other bridges. Each escort is the Keel's distant commander hull.
import { type Union, type UnionView } from '../../../shared/union/types.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { commandHull } from '../mission/keel/commandHull.ts';
import { DistrictMesh } from '../gpu/districtMesh.ts';
import type { City } from '../gpu/raumData.ts';
import { hanging } from '../gpu/unionProps.ts';
import type { Point } from '../gpu/capitalHulls.ts';
import { unionFlight } from './unionOrbit.ts';

export function escorts(city: City, view: UnionView, house: Union, now: number, steady: boolean) {
  const ship = house.ship;
  if (!ship) return;
  const flight = unionFlight(view.formations, ship.planet, house.tag, now, steady, view.directory);
  const aboard = flight.filter((row) => row.id.startsWith('union:' + house.tag + ':'));
  if (!aboard.length) return;
  const mesh = new DistrictMesh(city, 'north', () => [0, 0, 0, 0]);
  for (const [index, member] of aboard.entries()) {
    const flank = index % 2 ? 1 : -1;
    const row = Math.floor(index / 2);
    const rank = Math.floor(row / 3);
    const distance = 29 + 12 * rank;
    const abeam = flank * (0.29 + 0.205 * (row % 3)) * distance;
    const height = 1.6 + (0.111 - 0.043 * rank) * distance;
    const hull = commandHull(factions.indexOf(member.pledge!), rank > 0, member.livery);
    const scale = 0.103;
    const point = ([x, y, z]: Point): Point => [
      abeam + scale * (x * 0.92 - z * 0.392),
      height + y * scale,
      distance - scale * (x * 0.392 + z * 0.92),
    ];
    for (const face of hull.faces) {
      const tail = point(face.c);
      mesh.sheet(point(face.a), point(face.b), tail, tail, face.color, 11);
    }
    if (member.unionSigil)
      hanging(mesh, member.unionSigil, (x, y) => point([-9 + x / scale, 0.63 + y / scale, 3.4]), 0.49);
  }
  return mesh.finish();
}
