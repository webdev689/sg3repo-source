// Carriageway and urban traffic. Local -Z faces the registry, as in Union Avenue.
// The vehicles are separate tracked meshes so Court handles their motion and culling.
import { DistrictMesh } from './districtMesh.ts';
import type { City, Rect } from './raumData.ts';
import type { V } from './raumPath.ts';

const sides = [-1, 1],
  iron = '#263341',
  black = '#121a24',
  enamel = '#dfd5ba',
  amber = '#ffb652',
  steel = '#647483',
  bronze = '#c4854c',
  marker = '#9cdeed';

function subway(mesh: DistrictMesh, end: number, direction: number) {
  const mouth = end - direction * 2.284;
  mesh.box(1.82, 1.16, end + direction * 1.634, 3.55, 2.32, 0.25, iron, 6);
  mesh.box(0.15, 1.16, end - direction * 0.35, 0.28, 2.32, 3.87, iron, 6);
  mesh.box(1.83, 2.26, end - direction * 0.35, 3.67, 0.27, 3.916, black, 6);
  mesh.box(1.83, 1.17, end + direction * 1.432, 3.13, 1.99, 0.1, '#070c13');
  for (const side of sides) {
    const x = 1.83 + side * 1.61;
    mesh.beam([x, 1.63, mouth], [x - side * 0.48, 2.11, mouth], 0.16, steel);
    mesh.box(x, 1, mouth, 0.17, 1.99, 0.18, steel, 6);
    mesh.box(x, 1, mouth - direction * 0.1, 0.095, 1.2, 0.02, amber, 11);
    for (const bias of [0.2, 1.2]) {
      const z = mouth + direction * bias;
      mesh.box(1.83 + side * 0.6, 2.06, z, 1.08, 0.04, 0.13, '#598996', 11);
    }
  }
  mesh.box(1.83, 2.21, mouth - direction * 0.05, 3.65, 0.28, 0.15, steel, 6);
  for (const x of [0.86, 2.71]) {
    const inbound = direction > 0 ? x > 1 : x < 1;
    mesh.box(x, 2.24, mouth - direction * 0.15, 0.8, 0.38, 0.1, black);
    for (const signum of sides) {
      const z = mouth - direction * 0.22;
      if (inbound) mesh.beam([x + signum * 0.16, 2.31, z], [x, 2.16, z], 0.055, '#7feab7', 11);
      else mesh.beam([x + signum * 0.1, 2.34, z], [x - signum * 0.1, 2.14, z], 0.055, '#ff543c', 11);
    }
  }
  // Recessed guide lamps continue into the covered portion of both lanes.
  for (let level = 0; level < 4; level++) {
    const z = mouth + direction * (0.561 + level * 0.927);
    const shade = ['#638490', '#405861', '#324152', '#203042'][level]!;
    for (const side of sides) {
      const x = 1.83 + side * 1.472;
      mesh.box(x, 0.681, z, 0.046, 0.722, 0.128, shade, 11);
      mesh.beam([x, 1.593, z], [x - side * 0.419, 2.053, z], 0.057, shade, 11);
    }
  }
  mesh.block(-0.03, end, 0.21, 1.27);
  // A ribbed electrical cabinet and rescue hatch on the pedestrian side.
  mesh.box(-0.013, 1.11, end, 0.08, 1.82, 1.25, steel, 6);
  mesh.box(-0.072, 1.52, end, 0.05, 0.71, 1.12, black);
  for (let k = 0; k < 7; k++) mesh.box(-0.113, 1.24 + k * 0.09, end, 0.045, 0.04, 1, iron, 6);
  mesh.box(-0.082, 0.68, end, 0.06, 0.54, 1.12, iron);
  mesh.box(-0.136, 0.72, end + 0.24, 0.07, 0.06, 0.23, amber, 11);
  mesh.lamp(1.67, 1.95, mouth - direction * 0.8, 3.5, marker, 0.9);
}

export function highway(mesh: DistrictMesh) {
  mesh.box(1.84, 0.04, -42, 3.4, 0.08, 26, '#232732', 6);
  mesh.block(1.76, -42, 3.52, 28.5);
  for (let i = 0; i < 12; i++) mesh.box(1.83, 0.085, -31 - 2 * i, 0.06, 0.01, 1.08, enamel);
  for (const x of [0.13, 3.46]) {
    mesh.box(x, 0.13, -42, 0.21, 0.26, 24, iron, 6);
    mesh.box(x + (x < 1 ? 0.18 : -0.18), 0.09, -42, 0.04, 0.015, 24, bronze);
    mesh.box(x, 0.79, -42, 0.1, 0.09, 24, steel, 6);
    mesh.box(x, 0.83, -42, 0.115, 0.038, 24, bronze, 6);
    mesh.box(x, 0.38, -42, 0.095, 0.05, 24, iron);
    for (let i = 0; i < 12; i++) {
      const z = -31 - 2 * i;
      mesh.box(x, 0.5, z, 0.16, 0.75, 0.15, steel, 6);
      mesh.box(x, 0.86, z, 0.18, 0.092, 0.21, iron, 6);
      mesh.box(x, 0.882, z, 0.182, 0.03, 0.22, amber, 11);
      mesh.box(x, 0.143, z - 0.81, 0.22, 0.072, 1.23, '#789aaa', 11);
    }
  }
  subway(mesh, -29.5, 1);
  subway(mesh, -54.5, -1);
}

function cargo(mesh: DistrictMesh, dir: number, paint: string) {
  const z = dir * 0.63;
  mesh.box(0, 1.03, z, 1.23, 0.83, 1.47, '#45576b', 6);
  mesh.box(0, 1.4, z, 1.29, 0.09, 1.53, paint, 6);
  mesh.box(0, 0.94, z, 1.24, 0.18, 1.49, enamel);
  for (const side of sides) {
    for (let i = 0; i < 5; i++) {
      mesh.box(side * 0.625, 1, z + 0.34 * (i - 2), 0.04, 0.73, 0.065, iron);
    }
    mesh.box(side * 0.295, 1.04, dir * 1.385, 0.55, 0.67, 0.03, iron);
    mesh.box(side * 0.18, 1.04, dir * 1.412, 0.024, 0.61, 0.044, steel, 6);
    mesh.box(side * 0.5, 1.39, dir * 1.413, 0.15, 0.057, 0.042, amber, 11);
  }
}

function vehicle(mesh: DistrictMesh, i: number, dir: number) {
  const paint = ['#d78932', '#a63834', '#c6b898', '#267e81', '#cab9aa', '#8b4531'][i]!,
    truck = i === 2 || i === 5,
    shuttle = i === 1 || i === 4,
    glass = truck ? '#1d3140' : '#244558',
    glassTop = truck ? '#56747d' : '#42717e';
  const roof = truck ? 1.32 : shuttle ? 1.2 : 1.06;
  const topFront = truck ? -0.99 : shuttle ? -0.76 : -0.48,
    topRear = truck ? -0.16 : shuttle ? 1.02 : 0.76,
    windowFront = truck ? -1.32 : -1.07,
    windowRear = truck ? -0.09 : 1.21;
  mesh.box(0, 0.352, 0, 1.16, 0.25, 2.83, black, 6);
  mesh.box(0, 0.514, 0, 1.265, 0.275, 2.79, paint, 6);
  mesh.box(0, 0.561, 0, 1.29, 0.077, 2.7, i % 2 ? enamel : iron, 6);
  mesh.box(0, 0.451, -dir * 1.402, 1.17, 0.156, 0.05, iron);
  mesh.box(0, 0.498, dir * 1.412, 1.12, 0.157, 0.061, black);
  mesh.box(0, 0.45, dir * 1.45, 0.226, 0.092, 0.018, enamel);
  mesh.box(0, roof, (dir * (topRear + topFront)) / 2, 1.07, 0.065, topRear - topFront + 0.065, paint, 6);
  // Separate rakes for the windscreens, and tapered windows around the shoulders.
  const point = (side: number, along: number, upper: boolean): V => [
    side * (upper ? 0.515 : 0.603),
    upper ? roof : 0.642,
    along * dir,
  ];
  for (const [bottom, top] of [
    [windowFront, topFront],
    [windowRear, topRear],
  ] as const)
    mesh.sheet(
      point(1, bottom, false),
      point(-1, bottom, false),
      point(-1, top, true),
      point(1, top, true),
      glassTop,
      6,
    );
  for (const side of sides) {
    mesh.sheet(
      point(side, windowFront, false),
      point(side, topFront, true),
      point(side, topRear, true),
      point(side, windowRear, false),
      glass,
      6,
    );
    for (const [bottom, top] of [
      [windowFront, topFront],
      [windowRear, topRear],
    ] as const)
      mesh.beam(point(side, bottom, false), point(side, top, true), 0.059, paint);
    if (!truck) mesh.beam(point(side, 0.174, false), point(side, 0.246, true), 0.058, black);
    mesh.box(side * 0.636, 0.707, dir * (windowFront + 0.26), 0.13, 0.094, 0.115, paint, 6);
    mesh.box(side * 0.596, 0.34, 0, 0.137, 0.093, 1.23, iron, 6);
    for (const wheel of [-0.88, 0.89]) {
      mesh.tube([side * 0.49, 0.326, wheel], [side * 0.663, 0.326, wheel], 0.242, '#12151d', 1, 8);
      mesh.tube([side * 0.666, 0.326, wheel], [side * 0.681, 0.326, wheel], 0.101, steel, 6, 6);
      mesh.box(side * 0.641, 0.569, wheel, 0.059, 0.075, 0.38, iron, 6);
    }
    for (const end of sides) mesh.box(side * 0.495, 0.414, end * 1.421, 0.227, 0.156, 0.104, black);
    mesh.box(side * 0.468, 0.477, -dir * 1.478, 0.245, 0.087, 0.039, '#fff3cb', 11);
    mesh.box(side * 0.456, 0.45, dir * 1.478, 0.283, 0.058, 0.04, '#ff402f', 11);
    mesh.box(side * 0.566, 0.512, dir * 1.478, 0.061, 0.118, 0.04, '#ff7043', 11);
  }
  if (truck) cargo(mesh, dir, paint);
  else if (shuttle) {
    mesh.box(0, roof + 0.07, 0, 0.54, 0.087, 0.26, black, 6);
    mesh.box(0, roof + 0.15, 0, 0.36, 0.082, 0.18, amber, 11);
  } else {
    mesh.box(0, roof + 0.037, 0.14 * dir, 0.724, 0.016, 0.92, glass, 6);
  }
}

export function express(
  city: City,
  letter: (text: string) => Rect,
  install: (mesh: DistrictMesh, name: string, track: City['parts'][number]['track']) => void,
) {
  for (let i = 0; i < 6; i++) {
    const car = new DistrictMesh(city, 'north', letter);
    const dir = i % 2 ? -1 : 1;
    vehicle(car, i, dir);
    const ticks = dir === 1 ? 46 : 40;
    const track: City['parts'][number]['track'] = [];
    for (let k = 0; k < ticks; k++) {
      const phase = (k / ticks + Math.floor(i / 2) / 3) % 1;
      track.push([dir === 1 ? 0.99 : 2.64, 0, 42 + dir * (phase - 0.5) * 24.82, 0]);
    }
    install(car, 'Union express / ' + i, track);
  }
}
