// Street-side samples sit in the two centre bays under the long sign.
// Nothing projects beyond its drip edge or opens onto the through lane.
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { finish } from './marketSigns.ts';

const enamel = '#edf1d6';

export function streetCase(mesh: DistrictMesh, wall: number, centre: number, first: boolean) {
  const [base, , trim, light] = finish.atelier;
  const side = Math.sign(wall);
  const x = (out: number) => wall + side * out;
  // Face the samples out from either side of the building.
  const plate = (
    offset: number,
    y: number,
    out: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    mat = metal,
  ) => mesh.box(x(out), y, centre + offset * side, depth, height, width, color, mat);
  plate(0, 1.19, 0.089, 1.156, 1.25, 0.052, base);
  for (const end of sides) {
    plate(0, 1.19 + end * 0.59, 0.159, 1.18, 0.082, 0.173, trim);
    plate(end * 0.541, 1.19, 0.159, 0.072, 1.14, 0.142, iron);
  }
  plate(0, 1.708, 0.195, 0.953, 0.036, 0.067, light, glow);

  // Swatches and pennants are light enough to hang on the outside shutters.
  for (const [i, tint] of ['#b15b59', '#3975a6', '#3d8267', '#815f99'].entries()) {
    const n = (i - 1.5) * 0.222;
    const length = 0.51 + (first ? i : 3 - i) * 0.092;
    plate(n, 1.55 - length * 0.5, 0.16, 0.196, length, 0.064, tint, 2);
    plate(n, 1.6 - length, 0.199, 0.196, 0.044, 0.015, trim);
    plate(n, 1.44, 0.199, 0.054, 0.197, 0.019, enamel);
  }
  plate(0, 1.584, 0.156, 0.995, 0.044, 0.089, brass);
}

// Closed service hatches use a continuous locking bar so their status reads
// differently from the light-lined public entrances even from across the lane.
export function freightLock(mesh: DistrictMesh, back: number) {
  const [base, body, trim, light] = finish.atelier;
  mesh.box(0, 1.186, back + 0.139, 2.362, 0.189, 0.052, coal, metal);
  for (const side of sides) {
    mesh.box(side * 0.562, 1.181, back + 0.172, 0.943, 0.087, 0.031, steel, metal);
    mesh.box(side * 0.876, 1.181, back + 0.196, 0.124, 0.282, 0.053, trim, metal);
    mesh.box(side * 1.135, 1.181, back + 0.154, 0.198, 0.314, 0.119, body, metal);
    for (let i = 0; i < 3; i++) {
      const x = side * (0.362 + i * 0.169);
      mesh.beam([x - side * 0.041, 0.413, back + 0.127], [x + side * 0.041, 0.547, back + 0.127], 0.058, trim);
    }
  }
  mesh.box(0, 1.203, back + 0.183, 0.491, 0.409, 0.097, base, metal);
  mesh.box(0, 1.242, back + 0.235, 0.352, 0.046, 0.021, light, glow);
  for (let i = -1; i <= 1; i++) mesh.box(i * 0.096, 1.127, back + 0.236, 0.048, 0.06, 0.018, steel, metal);
}
