import type { DistrictMesh } from './districtMesh.ts';
import { coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { brass, frost, warm } from './terraceFrame.ts';

// The baked lower borough sits on the sea wall at y = -15.3. Every rooftop
// descends to it, including the old crane bases exposed by moving the viaduct.
const floor = -15.3;

export function lowerHarbour(mesh: DistrictMesh) {
  function pier(x: number, z: number, w: number, depth: number, height: number, colour: string) {
    mesh.box(x, (height + floor) / 2, z, w, height - floor + 0.15, depth, colour);
    mesh.box(x, height, z, w + 0.48, 0.28, depth + 0.48, iron, metal);
  }

  pier(-51, 77, 25, 25, -9.7, iron);
  pier(-75, 51, 15, 15, -10.6, iron);
  pier(54, 61, 13, 13, -8.9, iron);
  pier(88, 76, 12, 12, -7.4, iron);
  // The raised ramp's three existing legs share the crane's loading quay.
  pier(100, 93, 41, 51, -9, '#434453');
  pier(-113, 97, 36, 69, -8, '#434453');
  pier(125, 135, 54, 47, -8.8, '#434453');
  for (const side of sides) {
    pier(48 * side, 44, 16, 15, -7.6, iron);
    pier(15.5 * side, 68, 21, 9.3, -0.88, '#34323c');
    // Keep the city attached to the rear of the raised viaduct.
    pier(60 * side, 141, 60, 6, -7.8, iron);
    for (let i = 0; i < 5; i++) {
      const x = side * (42 + 11 * i);
      mesh.box(x, -8.07, 138.2, 9.45, 0.34, 0.76, steel);
      mesh.box(x, -8.73, 138.2, 6.56, 0.29, 0.76, i % 2 ? brass : steel, glow);
    }
  }

  // Stagger the banks so that the lower channel stays visible down the middle.
  // Heights are absolute. All the machinery is below the original skyline.
  function roof(x: number, z: number, w: number, depth: number, y: number, id: number) {
    const dir = Math.sign(x);
    const tint = x < 0 ? '#62505a' : '#485064';
    const light = x < 0 ? '#f5b379' : '#afc9d0';
    const edge = z - depth / 2;
    pier(x, z, w, depth, y, tint);
    mesh.box(x, y - 1.38, edge, w * 0.9, 1.29, 0.17, coal);
    mesh.box(x, y - 2.17, edge, w * 0.95, 0.16, 0.52, steel, metal);
    for (let bay = -2; bay <= 2; bay++) {
      const lit = (id + bay) % 3 !== 0;
      mesh.box(
        x + bay * w * 0.17,
        y - 1.37,
        edge - 0.11,
        w * 0.135,
        0.59,
        0.09,
        lit ? light : steel,
        lit ? glow : metal,
      );
    }
    const flank = x - (dir * w) / 2;
    mesh.box(flank, y - 1.38, z, 0.17, 1.31, depth * 0.85, coal);
    for (let bay = -1; bay <= 1; bay++)
      mesh.box(
        flank - dir * 0.11,
        y - 1.41,
        z + bay * depth * 0.28,
        0.08,
        0.38,
        depth * 0.21,
        bay ? light : tint,
        bay ? glow : metal,
      );
    if (id === 0) return;
    const end = x + dir * w * 0.21;
    mesh.box(end, y + 0.82, z, w * 0.39, 1.53, depth * 0.7, iron, metal);
    mesh.box(end, y + 1.62, z, w * 0.41, 0.16, depth * 0.72, steel, metal);
    for (let i = -1; i <= 1; i++) mesh.box(end, y + 1.73, z + i * depth * 0.17, w * 0.34, 0.13, depth * 0.12, coal);
    if (id % 2) {
      const mast = x - dir * w * 0.23;
      const top = y + 3.11;
      mesh.box(mast, y + 1.65, z, 0.16, 3.26, 0.16, iron, metal);
      mesh.box(mast, top - 0.67, z, 1.09, 0.12, 0.16, steel, metal);
      mesh.box(mast, top + 0.12, z, 0.31, 0.22, 0.31, '#ef704c', glow);
    } else {
      for (const end of sides) {
        const a = x - dir * w * 0.22,
          b = z + end * depth * 0.17;
        mesh.tube([a, y, b], [a, y + 1.06, b], 1.29, iron);
        mesh.tube([a, y + 1.06, b], [a, y + 1.22, b], 1.36, steel);
        mesh.tube([a, y + 1.22, b], [a, y + 1.24, b], 0.97, coal);
      }
    }
  }

  for (const [i, [x, z, w, depth, y]] of (
    [
      [-19, 89, 13, 10, -7],
      [20, 91, 17, 14, -8.4],
      [-34, 99, 13, 16, -5.8],
      [36, 105, 11, 14, -6.4],
      [-9, 101, 10, 12, -9.3],
      [11, 107, 11, 16, -6.5],
      [-24, 112, 11, 12, -4.9],
      [23, 116, 10, 13, -8.8],
      [-10, 131, 14, 12, -7.3],
      [11, 130, 13, 13, -5.2],
      [-33, 131, 17, 12, -7.1],
      [31, 132, 15, 10, -5.6],
      [-46, 118, 13, 19, -5.6],
      [47, 125, 12, 17, -7],
      [60, 110, 10, 18, -5.9],
      [-64, 100, 16, 12, -6.8],
      [-78, 124, 21, 22, -5.2],
      [72, 88, 10, 11, -6.3],
      [-34, 77, 12, 14, -8.1],
      [44, 81, 13, 17, -6.9],
    ] as const
  ).entries())
    roof(x, z, w, depth, y, i + 1);

  // The courier's lowest track sample is (-10, -4, -116); its hull is
  // 0.88 m below the origin. Set the landing surface immediately underneath.
  roof(-10, 116, 12, 12, -5.28, 0);
  mesh.tube([-10, -5.18, 116], [-10, -4.93, 116], 4.84, steel, metal, 16);
  mesh.tube([-10, -4.93, 116], [-10, -4.9, 116], 4.47, coal, metal, 16);
  for (const side of sides) {
    for (const end of sides) mesh.box(-10 + side * 5, -5, 116 + end * 5, 0.45, 0.38, 0.45, warm, glow);
    // Running lights lead into the deep service channel and meet the viaduct.
    mesh.box(side * 2.7, -14.73, 112, 0.77, 1.31, 60, iron, metal);
    mesh.box(side * 2.7, -14.02, 112, 0.48, 0.19, 60, steel, metal);
    for (let i = 0; i < 13; i++)
      mesh.box(side * 2.7, -13.86, 85 + 4.5 * i, 0.23, 0.14, 1.3, i % 3 ? frost : warm, glow);
  }
  mesh.box(0, -15.28, 112, 4.82, 0.19, 60, coal, metal);
}
