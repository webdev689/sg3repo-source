import { lowerHarbour } from './courtHarbour.ts';
import { lookout } from './courtPromenade.ts';
import type { DistrictMesh } from './districtMesh.ts';
import { coal, glow, metal, sides, steel } from './industrialFrame.ts';
import type { City, Part } from './raumData.ts';
import { brass, frost, iron, warm } from './terraceFrame.ts';

export const LOOKOUT_REACH = 83;
const shoulder = 74;
const pier = 2.5;
const wing = 9.5;
const railDepth = LOOKOUT_REACH + 0.5;

// Measured at the player's centre, half a metre inside the handrail.
export function onLookout(x: number, z: number) {
  return z <= -25 && z >= -LOOKOUT_REACH && Math.abs(x) <= (z <= -shoulder ? wing : pier);
}

/** Keep the original Lookout's two radio sets at the entrance. Move its complete
 * rail, feet and caps to the outer lip without stretching the mesh or its UVs. */
export function openShore(city: City, vertices: Float32Array, rail: Part) {
  const stride = 12;
  const triangle = stride * 3;
  const end = (rail.first + rail.count) * stride;
  for (let i = rail.first * stride + 2; i < end; i += stride) {
    if (vertices[i]! < -25) vertices[i] = vertices[i]! - (railDepth - 25.57);
    rail.min[2] = Math.min(rail.min[2], vertices[i]!);
  }

  // The two downtown districts occupied the old vista. The original viaduct
  // crossed the new walk at chest height and the shore rose right at its end.
  // Move these two intact batches BEFORE cutting the district openings. In the
  // baked Perimeter they are separate contiguous north-facing runs spanning
  // both banks, split by the foundation. Side towers stay beside the yards.
  const outer = city.parts.find((part) => part.id === 'Perimeter');
  if (!outer) return;
  const crossing = 75;
  const skyline = 92;
  const stop = (outer.first + outer.count) * stride;
  let left = Infinity,
    right = -Infinity,
    far = 0;
  let first = outer.first * stride;
  for (let a = first; a <= stop; a += triangle) {
    if (a < stop && Math.max(vertices[a + 2]!, vertices[a + stride + 2]!, vertices[a + 2 * stride + 2]!) < -63) {
      for (let i = a; i < a + triangle; i += stride) {
        left = Math.min(left, vertices[i]!);
        right = Math.max(right, vertices[i]!);
        far = Math.min(far, vertices[i + 2]!);
      }
      continue;
    }
    if (left < -85 && right > 85 && a - first > 12 * triangle) {
      const offset = far < -100 ? skyline : crossing;
      for (let i = first + 2; i < a; i += stride) vertices[i] = vertices[i]! - offset;
      outer.min[2] = Math.min(outer.min[2], far - offset);
    }
    first = a + triangle;
    left = Infinity;
    right = -Infinity;
    far = 0;
  }
  // The bridge's illuminated boards are baked separately in the decal pass.
  for (let a = outer.first * stride; a < stop; a += triangle) {
    const z = vertices[a + 2]!;
    if (
      vertices[a + 11] === 12 &&
      (z === -64 || z === Math.fround(-65.39)) &&
      vertices[a + stride + 2] === z &&
      vertices[a + 2 * stride + 2] === z
    )
      for (let i = a + 2; i < a + triangle; i += stride) vertices[i] = z - crossing;
  }
  for (const [point, , , , parent] of city.glows) {
    if (!parent && point[2] < -63 && point[2] > -72) point[2] -= crossing;
  }
}

function rail(mesh: DistrictMesh, across: number, depth: number, deltaX: number, deltaZ: number, posts: number) {
  const run = Math.hypot(deltaX, deltaZ);
  const length = run / posts;
  const horizontal = deltaX !== 0;
  const beam = (
    x: number,
    y: number,
    z: number,
    width: number,
    h: number,
    size: number,
    tint: string,
    material = metal,
  ) => mesh.box(x, y, z, horizontal ? size : width, h, horizontal ? width : size, tint, material);
  for (const [y, w, h, tint] of [
    [0.08, 0.28, 0.15, iron],
    [0.29, 0.056, 0.056, steel],
    [0.96, 0.144, 0.09, brass],
  ] as const)
    beam(across + deltaX * 0.5, y, depth + deltaZ * 0.5, w, h, run, tint);
  for (let i = 0; i <= posts; i++) {
    const x = across + (deltaX * i) / posts,
      z = depth + (deltaZ * i) / posts;
    beam(x, 0.52, z, 0.13, 1, 0.14, iron);
    beam(x, 0.22, z, 0.205, 0.41, 0.235, coal);
    beam(x, 1.027, z, 0.17, 0.055, 0.23, steel);
    if (i < posts && i % 2 === 0)
      beam(x + deltaX / (posts * 2), 0.154, z + deltaZ / (posts * 2), 0.285, 0.03, length * 0.44, warm, glow);
  }
}

// Centre line is local +Z, towards the original northern shore. The tram runs
// overhead at 44 metres. Leave both sides open to the yards and the drop.
export function northDeck(mesh: DistrictMesh) {
  const edge = pier + 0.5;
  const sideEdge = wing + 0.5;
  const start = 25.57;
  const back = shoulder - 0.5;
  const deck = '#61616a';
  const run = back - start;
  const depth = railDepth - back;

  mesh.box(0, -0.245, start + run / 2, edge * 2 + 0.5, 0.48, run, iron, metal);
  mesh.box(0, -0.4, back + depth / 2, sideEdge * 2 + 0.66, 0.79, depth + 0.6, iron, metal);
  const plate = run / 24;
  for (let i = 0; i < 24; i++) {
    const z = start + (i + 0.5) * plate;
    mesh.box(0, 0.001, z, 5.62, 0.016, plate - 0.032, i % 4 === 0 ? '#525660' : deck, 2);
    for (const side of sides) {
      mesh.box(side * 2.37, 0.011, z, 0.08, 0.01, plate - 0.036, brass, metal);
      if (i % 4 === 0) {
        mesh.box(side * 2.101, 0.014, z, 0.32, 0.009, 0.68, coal, metal);
        for (let j = -2; j <= 2; j++) mesh.box(side * 2.101, 0.02, z + j * 0.117, 0.28, 0.012, 0.035, steel, metal);
      }
    }
  }
  for (const side of sides) {
    // The original radio sets bracket the entrance from the plaza.
    rail(mesh, side * edge, start, side * (sideEdge - edge), 0, 4);
    rail(mesh, side * edge, start, 0, run, 24);
    rail(mesh, side * edge, back, side * (sideEdge - edge), 0, 4);
    rail(mesh, side * sideEdge, back, 0, 75 - back, 1);
    rail(mesh, side * sideEdge, 78.5, 0, railDepth - 78.5, 3);
    mesh.box(side * 5.08, 0.681, start - 0.096, 3.02, 0.716, 0.162, coal, metal);
    mesh.box(side * 5.08, 1.056, start - 0.096, 3.03, 0.051, 0.18, brass, metal);
    mesh.sign(side * 5.08, 0.69, start - 0.18, 2.63, 0.324, 'NORTH LOOKOUT', warm);
    for (const z of [26.1, 38.8, 56.2, 72.9, 82.9]) {
      const x = side * (z > back ? sideEdge : edge);
      mesh.box(x, 0.284, z, 0.38, 0.556, 0.385, iron, metal);
      mesh.box(x, 0.463, z, 0.41, 0.137, 0.41, warm, glow);
      mesh.lamp(x, 0.56, z, 3.45, warm, 0.9);
    }
    // Ribbed hangers under the deck, visible through the open gallery bays.
    mesh.box(side * 2.43, -0.65, start + run / 2, 0.425, 0.64, run, coal, metal);
    for (let i = 0; i < 4; i++) {
      const z = start + (run * (i + 0.5)) / 4;
      mesh.tube([side * 1.65, -9, z], [side * 1.65, -0.42, z], 0.4, iron, metal);
      for (const dir of sides) mesh.beam([side * 1.65, -3.8, z], [side * 2.65, -0.42, z + dir * 3.62], 0.35, steel);
    }
    for (const z of [back + 1, back + depth * 0.5, railDepth - 0.71]) {
      mesh.beam([side * 1.69, -4.5, back], [side * (sideEdge - 0.55), -0.76, z], 0.55, steel);
      mesh.box(side * 5.41, -0.81, z, 9.22, 0.36, 0.59, coal, metal);
    }
    mesh.tube([side * 1.69, -15.8, back], [side * 1.69, -0.32, back], 0.71, iron, metal);
  }

  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 5; j++)
      mesh.box(2 * i - 9, 0, back + 2 * j + 1, 1.977, 0.02, 1.976, (i + j) % 2 ? '#676973' : deck, 2);
  // Echo the astronomical pavement with an inlaid bearing ring in the public deck.
  const centre = 78.5;
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    const sine = Math.sin(a),
      cosine = Math.cos(a);
    mesh.box(2.24 * sine, 0.019, centre + 2.24 * cosine, 0.43, 0.012, 0.043, brass, metal, a);
    mesh.box(
      2.5 * sine,
      0.019,
      centre + 2.5 * cosine,
      i % 8 === 0 ? 0.11 : 0.046,
      0.013,
      i % 4 === 0 ? 0.36 : 0.145,
      i % 8 === 0 ? warm : frost,
      i % 8 === 0 ? glow : metal,
      a,
    );
    if (i % 8 === 0) {
      const tip = i === 0 ? 2.1 : 1.37;
      for (const side of sides)
        mesh.beam(
          [side * cosine * 0.31, 0.039, centre - side * sine * 0.31],
          [sine * tip, 0.039, centre + cosine * tip],
          0.042,
          brass,
        );
    }
  }
  lookout(mesh, -9.07, 79);
  lowerHarbour(mesh);
}
