import { districtPoint } from './districtMesh.ts';
import type { City } from './raumData.ts';

// The four workshops share a footprint in the published city. The original counter is
// 6.6 metres behind the front edge. Stop the guide on its public side, on a half-metre cell.
const frontage = 36;
const originalFront = 12.4;
const originalDesk = 19;
const originalCentre = 13;
export function envoyApproach(index: number) {
  const [x, , z] = districtPoint(index, 0, 0, frontage + Math.round(originalDesk - originalFront - 2.5));
  return { x, z };
}

/**
 * The workshop, its desk and the work in progress are one rigid set. Turn the entrance
 * towards the plaza and line it up with the avenue. Geometry and points attached to moving
 * parts are in their own local space. Only the parent pose of those parts should move.
 */
export function relocateWorkshop(city: City, vertices: Float32Array, index: number, faction: string) {
  const hall = city.parts.find((part) => part.id === faction);
  if (!hall) return;
  const [centre, , end] = districtPoint(index, 0, 0, frontage);
  const side = Math.sign(centre);
  const along = Math.sign(end);
  const turn = -side * along;
  const yaw = (turn * Math.PI) / 2;
  const across = (z: number) => centre + turn * (z - originalCentre * along);
  const down = (x: number) => end - turn * (x - originalFront * side);
  const local = (x: number, z: number) =>
    x * side >= 12 && x * side < 24 && Math.abs(z * along - originalCentre) < 8.06;

  // Quarter turns preserve winding and all decal UVs. Rotate the normals with the facade.
  for (let i = hall.first * 12; i < (hall.first + hall.count) * 12; i += 12) {
    const x = vertices[i]!,
      normalX = vertices[i + 3]!;
    vertices[i] = across(vertices[i + 2]!);
    vertices[i + 2] = down(x);
    vertices[i + 3] = turn * vertices[i + 5]!;
    vertices[i + 5] = -turn * normalX;
  }
  const { min, max } = hall;
  hall.min = [Math.min(across(min[2]), across(max[2])), min[1], Math.min(down(min[0]), down(max[0]))];
  hall.max = [Math.max(across(min[2]), across(max[2])), max[1], Math.max(down(min[0]), down(max[0]))];
  const place = (pos: [number, number, number, ...unknown[]]) => {
    const x = pos[0];
    pos[0] = across(pos[2]);
    pos[2] = down(x);
  };
  for (const part of city.parts) {
    if (!part.id.startsWith(faction + ' / ')) continue;
    for (const sample of part.track) {
      place(sample);
      sample[3] += yaw;
    }
  }
  for (const block of city.blocks) {
    if (!local(block.x, block.z)) continue;
    const { x, z, c, s } = block;
    block.x = across(z);
    block.z = down(x);
    block.c = -turn * s;
    block.s = turn * c;
    if ('yaw' in block && typeof block.yaw === 'number') block.yaw += yaw;
  }
  for (const lamps of [city.lights, city.glows]) {
    for (const [pos, , , , parent] of lamps) if (!parent && local(pos[0], pos[2])) place(pos);
  }
  for (const plant of city.flora) if (local(plant[0], plant[2])) place(plant);
  const envoy = city.people.find((person) => person.id === 'envoy-' + index);
  if (envoy)
    for (const sample of envoy.track) {
      const [x, z] = sample;
      sample[0] = across(z);
      sample[1] = down(x);
      sample[2] += yaw;
    }
}
