// Street-side samples sit in the two centre bays under the long sign.
// Nothing projects beyond its drip edge or opens onto the through lane.
import type { ShopDesign } from './marketPlan.ts';
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { finish } from './marketSigns.ts';

const copper = '#c68052';
const enamel = '#edf1d6';

export function streetCase(mesh: DistrictMesh, id: ShopDesign, wall: number, centre: number, first: boolean) {
  const [base, body, trim, light] = finish[id];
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
  const dial = (y: number, out: number, radius: number, color: string) =>
    mesh.tube([x(out - 0.035), y, centre], [x(out), y, centre], radius, color, metal, 12);
  plate(0, 1.19, 0.089, 1.156, 1.25, 0.052, base);
  for (const end of sides) {
    plate(0, 1.19 + end * 0.59, 0.159, 1.18, 0.082, 0.173, trim);
    plate(end * 0.541, 1.19, 0.159, 0.072, 1.14, 0.142, iron);
  }
  plate(0, 1.708, 0.195, 0.953, 0.036, 0.067, light, glow);

  if (id === 'atelier') {
    // Swatches and pennants are light enough to hang on the outside shutters.
    for (const [i, tint] of ['#b15b59', '#3975a6', '#3d8267', '#815f99'].entries()) {
      const n = (i - 1.5) * 0.222;
      const length = 0.51 + (first ? i : 3 - i) * 0.092;
      plate(n, 1.55 - length * 0.5, 0.16, 0.196, length, 0.064, tint, 2);
      plate(n, 1.6 - length, 0.199, 0.196, 0.044, 0.015, trim);
      plate(n, 1.44, 0.199, 0.054, 0.197, 0.019, enamel);
    }
    plate(0, 1.584, 0.156, 0.995, 0.044, 0.089, brass);
  } else if (id === 'convenience') {
    if (first) {
      // A first-aid satchel with a carrying loop and two buckled straps.
      plate(0, 1.491, 0.146, 0.357, 0.043, 0.057, steel);
      plate(0, 1.07, 0.153, 0.897, 0.64, 0.094, trim);
      for (const end of sides) {
        plate(end * 0.155, 1.433, 0.146, 0.045, 0.111, 0.057, steel);
        plate(end * 0.31, 1.07, 0.201, 0.08, 0.654, 0.036, body);
        plate(end * 0.31, 1.003, 0.224, 0.104, 0.077, 0.024, brass);
      }
      plate(0, 1.07, 0.208, 0.342, 0.105, 0.035, enamel);
      plate(0, 1.07, 0.208, 0.105, 0.342, 0.034, enamel);
    } else {
      // Cold packs and sealed ampoules sorted by stripe colour.
      for (const end of sides) {
        const y = 1.165 + end * 0.257;
        plate(0, y - 0.22, 0.168, 1.02, 0.041, 0.132, steel);
        for (let i = -1; i <= 1; i++) {
          const z = i * 0.297;
          plate(z, y - 0.027, 0.158, 0.231, 0.335, 0.102, i === end ? '#b69246' : '#558ea4');
          plate(z, y + 0.166, 0.162, 0.128, 0.062, 0.083, steel);
          plate(z, y - 0.007, 0.213, 0.23, 0.067, 0.019, enamel);
        }
      }
    }
  } else if (id === 'black') {
    // Ribbed transit cases and an armoured lock with a visible bolt.
    if (first) {
      for (const end of sides) {
        const y = 1.15 + end * 0.249;
        plate(0, y, 0.158, 0.965, 0.438, 0.099, end < 0 ? body : iron);
        plate(0, y + 0.059, 0.209, 0.954, 0.038, 0.022, coal);
        for (const edge of sides) {
          plate(edge * 0.34, y, 0.211, 0.083, 0.454, 0.041, coal);
          plate(edge * 0.34, y + 0.064, 0.231, 0.107, 0.134, 0.022, steel);
        }
        for (let i = -1; i <= 1; i++) {
          const z = centre + i * 0.139;
          mesh.beam([x(0.218), y - 0.148, z - 0.043], [x(0.218), y - 0.028, z + 0.043], 0.046, trim);
        }
      }
    } else {
      for (let i = -2; i <= 2; i++) plate(i * 0.196, 1.16, 0.132, 0.103, 0.984, 0.045, iron);
      plate(0, 1.16, 0.163, 1.02, 0.146, 0.041, steel);
      dial(1.16, 0.187, 0.344, trim);
      dial(1.16, 0.212, 0.264, coal);
      plate(0, 1.206, 0.218, 0.094, 0.178, 0.021, light, glow);
      plate(0, 1.091, 0.218, 0.154, 0.091, 0.021, light, glow);
    }
  } else if (first) {
    // A recovered impeller hung by its hub.
    dial(1.16, 0.144, 0.468, steel);
    dial(1.16, 0.165, 0.399, coal);
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      const start = angle + 0.493;
      mesh.beam(
        [x(0.18), 1.16 + Math.sin(start) * 0.106, centre + Math.cos(start) * 0.106],
        [x(0.18), 1.16 + Math.sin(angle) * 0.361, centre + Math.cos(angle) * 0.361],
        0.123,
        i % 2 ? copper : trim,
      );
    }
    dial(1.16, 0.243, 0.145, brass);
  } else {
    // Cut ingots with a pair of tie-downs, alternating alloys.
    for (let i = 0; i < 4; i++) {
      plate(0, 0.788 + i * 0.218, 0.156, 0.904, 0.19, 0.101, i % 2 ? copper : steel);
      plate(0, 0.843 + i * 0.218, 0.208, 0.896, 0.03, 0.011, i % 2 ? brass : enamel);
    }
    for (const end of sides) {
      plate(end * 0.274, 1.131, 0.221, 0.086, 0.929, 0.033, iron);
      plate(end * 0.274, 1.09, 0.238, 0.113, 0.096, 0.018, trim);
    }
  }
}

// Closed service hatches use a continuous locking bar so their status reads
// differently from the light-lined public entrances even from across the lane.
export function freightLock(mesh: DistrictMesh, id: ShopDesign, back: number) {
  const [base, body, trim, light] = finish[id];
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
