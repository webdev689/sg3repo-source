// South, immediately behind Arrivals. The service tunnels hide both ends of
// the moving carriageway. The public footway and all the doors stay at grade.
import { DistrictMesh } from './districtMesh.ts';
import type { City, Person, Rect } from './raumData.ts';
import { postTrack } from './courtShift.ts';
import { express, highway } from './unionTransit.ts';
import { registry } from './unionRegistry.ts';

export const unionmaster = 'unionmaster';
export const counter = { x: 0, z: 67.5 };
export const unionStop = { x: 0, z: 65.5 };
export const onAvenue = (x: number, z: number) => z >= 25 && z <= 70.5 && Math.abs(x) <= 4.4;
const steel = '#3b4653',
  dark = '#222536',
  ink = '#101a27',
  copper = '#b47852',
  mint = '#94ebcc',
  honey = '#ffd496',
  brick = '#774944';
const sides = [-1, 1];
type Signs = (text: string) => Rect;
type Install = (mesh: DistrictMesh, name: string, track?: City['parts'][number]['track']) => void;

// The shopfronts sit flush with the existing footway. Use single sheets on
// the occupied side of the blocks for glass, shelves and all painted trim.
function storefront(mesh: DistrictMesh, side: number, z: number, index: number) {
  const kind = (index + (side > 0 ? 1 : 0)) % 4;
  const light = ['#ffc575', '#7ad9d0', '#ff9053', '#a7ccee'][kind]!;
  const paint = ['#695341', '#476b63', '#853a33', '#36586c'][kind]!;
  const plate = (x: number, y: number, shift: number, w: number, h: number, color: string, mat = 2) => {
    const across = x * side,
      left = z + shift - w / 2,
      right = left + w,
      b = y - h / 2,
      t = y + h / 2;
    mesh.sheet([across, b, left], [across, b, right], [across, t, right], [across, t, left], color, mat);
  };
  mesh.box(side * 3.51, 1.36, z, 0.119, 2.72, 5.31, dark);
  mesh.box(side * 3.42, 0.28, z, 0.24, 0.55, 4.93, paint, 6);
  mesh.box(side * 3.37, 0.553, z, 0.28, 0.117, 5, copper, 6);
  mesh.box(side * 3.39, 2.44, z, 0.28, 0.32, 4.9, paint, 6);
  // The service door and glowing keypad break up the shop window.
  plate(3.397, 1.16, 1.77, 1.07, 2.3, steel, 6);
  plate(3.385, 1.49, 1.77, 0.873, 1.256, ink);
  plate(3.374, 1.54, 1.77, 0.733, 1.014, '#355064', 6);
  mesh.box(side * 3.31, 1.05, z + 1.44, 0.18, 0.38, 0.052, copper, 6);
  mesh.box(side * 3.34, 1.51, z + 1.049, 0.18, 0.39, 0.17, dark);
  plate(3.24, 1.61, 1.049, 0.128, 0.089, light, 11);
  for (const offset of [-2.42, 1.167, 2.405]) {
    mesh.box(side * 3.39, 1.4, z + offset, 0.238, 2.8, 0.12, steel, 6);
    mesh.box(side * 3.265, 1.16, z + offset, 0.031, 1.83, 0.021, copper);
  }
  if (kind === 3) {
    // Machine shop shutters and the narrow light above them.
    for (let j = 0; j < 11; j++) mesh.box(side * 3.41, 0.688 + j * 0.135, z - 0.634, 0.124, 0.119, 3.39, steel, 6);
    mesh.box(side * 3.37, 2.156, z - 0.634, 0.072, 0.1, 3.22, light, 11);
  } else {
    const glass = ['#a26439', '#2a6061', '#b8693d'][kind]!;
    plate(3.431, 1.44, -0.647, 3.36, 1.702, glass, 6);
    plate(3.419, 2.037, -0.647, 3.339, 0.293, light, 11);
    for (const y of [0.757, 1.297, 1.843]) plate(3.385, y, -0.647, 3.27, 0.068, ink, 6);
    for (let level = 0; level < 2; level++) {
      for (let k = 0; k < 10; k++) {
        if ((k + level + index) % 7 === 4) continue;
        const shift = -2.066 + k * 0.316,
          base = 0.792 + level * 0.54;
        const h = 0.129 + 0.059 * ((k * 7 + level * 3 + index) % 5);
        const fill = [ink, '#51352a', steel, '#53333d'][(k * 3 + level + index) % 4]!;
        plate(3.377, base + h / 2, shift, 0.259, h, fill);
        if (kind === 2) plate(3.373, base + h + 0.024, shift, 0.107, 0.08, fill);
        plate(3.365, base + h * 0.521, shift, 0.155, 0.045, k % 3 ? paint : honey);
      }
    }
    for (const bias of sides) mesh.box(side * 3.36, 1.429, z - 0.647 + bias * 0.777, 0.099, 1.723, 0.059, dark, 6);
  }
  const tip = side * (kind === 3 ? 2.917 : 2.47);
  mesh.sheet(
    [side * 3.5, 3.02, z - 2.6],
    [side * 3.5, 3.02, z + 2.6],
    [tip, 2.58, z + 2.6],
    [tip, 2.58, z - 2.6],
    paint,
  );
  mesh.box(tip, 2.571, z, 0.137, 0.217, 5.19, paint);
  mesh.box(tip, 2.465, z, 0.137, 0.038, 5.19, copper);
  mesh.box(side * 3.12, 2.434, z, 0.137, 0.044, 3.86, light, 11);
  for (const bias of sides)
    mesh.beam([side * 3.42, 2.022, z + bias * 2.405], [tip, 2.527, z + bias * 2.405], 0.071, copper);
  mesh.lamp(side * 2.68, 2.2, z - 0.71, 3.64, light, 0.81);
  if (index !== 5) shopMark(mesh, side, z + (index === 4 ? 1.832 : -0.713), kind, light, paint);
}

// Backlit blades carry a cup, a cross, a sun or a pair of freighter chevrons.
function shopMark(mesh: DistrictMesh, side: number, z: number, kind: number, light: string, paint: string) {
  const x = side * 2.729,
    y = z < -48 ? 4.823 : kind % 2 ? 3.713 : 3.965;
  for (const height of [-0.44, 0.44]) mesh.box(side * 3.102, y + height, z, 0.97, 0.093, 0.104, copper, 6);
  mesh.box(x, y, z, 0.965, 1.35, 0.201, paint, 6);
  for (const bias of sides) {
    const plane = z + bias * 0.151;
    mesh.box(x, y, z + bias * 0.105, 0.846, 1.204, 0.039, ink, 6);
    const bar = (a: number, b: number, endX: number, endY: number, w: number) =>
      mesh.beam([x + a, y + b, plane], [x + endX, y + endY, plane], w, light, 11);
    if (kind === 0) {
      bar(-0.243, -0.026, 0.177, -0.026, 0.088);
      bar(-0.237, -0.109, 0.156, -0.109, 0.083);
      bar(-0.208, -0.189, 0.129, -0.189, 0.085);
      bar(0.235, -0.164, 0.259, -0.013, 0.057);
      bar(0.13, -0.157, 0.246, -0.157, 0.054);
      bar(0.15, -0.013, 0.276, -0.013, 0.048);
      for (const signum of sides) bar(signum * 0.105 - 0.056, 0.106, signum * 0.105 + 0.011, 0.324, 0.043);
      bar(-0.276, -0.32, 0.264, -0.32, 0.045);
    } else if (kind === 1) {
      bar(-0.293, 0, 0.293, 0, 0.141);
      bar(0, -0.311, 0, 0.311, 0.141);
    } else if (kind === 2) {
      for (let k = 0; k < 8; k++) {
        const across = Math.cos((k * Math.PI) / 4),
          rise = Math.sin((k * Math.PI) / 4);
        bar(0.193 * across, 0.193 * rise, 0.341 * across, 0.341 * rise, 0.052);
      }
      mesh.box(x, y, plane, 0.186, 0.186, 0.052, light, 11);
    } else
      for (const signum of sides)
        for (const offset of [-0.127, 0.127]) bar(signum * 0.282, offset - 0.107, 0, offset + 0.111, 0.088);
    for (const signum of sides) bar(-0.342, signum * 0.482, 0.342, signum * 0.482, 0.034);
  }
}

function tenement(mesh: DistrictMesh, side: number, index: number) {
  const z = -(28 + index * 5.65),
    x = side * 4.22;
  const floors = 3 + ((index * 13 + (side + 1) * 7) % 4);
  const cladding = [brick, steel, '#696b5d', '#494d63'][(index + side + 1) % 4]!;
  mesh.box(x, floors * 1.56, z, 1.32, floors * 3.12, 5.63, cladding);
  mesh.block(4.054 * side, z, 1.61, 5.64);
  const lip = floors * 3.12;
  mesh.box(side * 4.12, lip, z, 1.504, 0.271, 5.69, steel, 6);
  mesh.box(side * 3.53, lip - 0.291, z, 0.181, 0.409, 5.64, dark);
  mesh.box(side * 4.18, lip + 0.581, z - 1.23, 0.753, 1.092, 1.46, dark, 6);
  mesh.box(side * 4.18, lip + 1.819, z - 1.231, 0.067, 2.17, 0.067, steel);
  mesh.box(side * 4.18, lip + 2.964, z - 1.23, 0.11, 0.124, 0.111, '#ff5245', 11);
  mesh.box(side * 3.505, lip / 2, z - 2.698, 0.32, lip, 0.153, dark);
  mesh.box(side * 3.397, lip / 2, z - 2.512, 0.093, lip, 0.093, copper, 6);
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * 3.12;
    mesh.box(side * 3.5, y + 0.12, z, 0.456, 0.275, 5.65, dark, 6);
    mesh.box(side * 3.46, y + 0.315, z, 0.298, 0.086, 5.61, copper, 6);
    for (let k = -1; k <= 1; k++) {
      const offset = 1.47 * k,
        lit = (19 * index + floor * 5 + k * 3 + side) % 7;
      const glass = lit <= 2 ? (lit === 1 ? '#8ab7b6' : '#ddb581') : lit % 2 ? '#40576b' : '#293847';
      const local = (n: number) => z + offset + n;
      const across = side * 3.446;
      mesh.box(side * 3.55, y + 1.54, z + offset, 0.172, 1.842, 1.314, dark);
      mesh.sheet(
        [across, y + 0.747, local(-0.557)],
        [across, y + 0.747, local(0.557)],
        [across, y + 2.335, local(0.557)],
        [across, y + 2.335, local(-0.557)],
        glass,
        lit <= 2 ? 11 : 6,
      );
      mesh.box(side * 3.413, y + 1.91, z + offset, 0.094, 0.085, 1.23, steel);
      if (lit === 2 || lit === 5) mesh.box(side * 3.384, y + 2.19, z + offset, 0.074, 0.54, 1.183, cladding);
    }
    if (index !== 5 && (floor + index + side * 2) % 3 === 1) {
      mesh.box(side * 3.086, y + 0.27, z, 0.969, 0.173, 4.24, steel, 6);
      mesh.box(side * 2.657, y + 1.167, z, 0.073, 0.092, 4.13, copper, 6);
      mesh.box(side * 2.657, y + 0.697, z, 0.056, 0.39, 4.13, dark, 6);
      for (let k = -2; k <= 2; k++) mesh.box(side * 2.657, y + 0.76, z + k * 1.024, 0.086, 0.831, 0.086, steel, 6);
      for (const signum of sides)
        mesh.beam(
          [side * 2.657, y + 1.167, z + signum * 2.046],
          [side * 3.447, y + 1.167, z + signum * 2.046],
          0.078,
          copper,
          6,
        );
    }
  }
  storefront(mesh, side, z, index);
}

function festoon(mesh: DistrictMesh, z: number, base: number, shift: number) {
  const point = (i: number): [number, number, number] => [i * 0.708, base + 0.044 * i * i, z + i * shift];
  for (let i = -5; i < 5; i++) {
    mesh.beam(point(i), point(i + 1), 0.024, ink);
    if (Math.abs(i) >= 5) continue;
    const [x, y, w] = point(i);
    mesh.box(x, y - 0.079, w, 0.055, 0.143, 0.055, dark, 6);
    mesh.box(x, y - 0.179, w, 0.09, 0.121, 0.096, i % 3 ? honey : mint, 11);
  }
}
function paving(mesh: DistrictMesh) {
  mesh.box(0, -0.33, -48, 9.64, 0.66, 46.6, steel, 6);
  for (let i = 0; i < 32; i++) {
    const z = -25.45 - i * 1.43;
    if (i >= 23) {
      mesh.box(0, 0.005, z, 8.91, 0.01, 1.414, i % 2 ? '#464857' : '#474757', 6);
      continue;
    }
    mesh.box(1.925, 0.005, z, 5.012, 0.01, 1.41, '#40424a', 2);
    for (let k = 0; k < 3; k++) {
      const x = -0.948 - k * 0.804;
      mesh.box(x, 0.005, z, 0.783, 0.012, 1.408, ['#565867', '#605e64', '#565966', '#565760'][(k + i * 3) % 4]!, 2);
    }
    mesh.box(-3.638, 0.005, z, 1.331, 0.012, 1.408, '#373e4b', 2);
    mesh.box(-0.436, 0.016, z, 0.048, 0.012, 1.372, copper, 6);
    mesh.box(-0.368, 0.016, z, 0.012, 0.012, 1.372, copper, 6);
    if (i % 3 === 0) {
      mesh.box(-0.204, 0.018, z, 0.189, 0.018, 0.888, ink);
      for (let k = -2; k <= 2; k++) mesh.box(-0.204, 0.029, z + k * 0.16, 0.154, 0.023, 0.044, steel, 6);
    }
    if (i >= 22) continue;
    mesh.box(-1.549, 0.018, z, 0.056, 0.013, 1.414, copper, 6);
    if (i % 3 === 0) {
      mesh.box(-1.549, 0.028, z, 0.701, 0.013, 0.698, dark, 6, Math.PI / 4);
      for (const signum of sides)
        mesh.beam([-1.549 + signum * 0.216, 0.047, z + 0.111], [-1.549, 0.047, z - 0.112], 0.042, mint, 11);
    }
  }
}

export function buildAvenue(city: City, letter: Signs, install: Install) {
  // Deck labels occupy three of the existing atlas's 32 shared rows.
  for (const name of ['AIRLOCK', 'GALACTIC MAP', 'FURNISH']) letter(name);
  const mesh = new DistrictMesh(city, 'north', letter);
  // Return the original doorway edges to the lintel, framing the view
  // from the landing pad to the lit footpath beyond the old Arrivals doors.
  for (const side of sides) {
    mesh.box(side * 2.79, 2, -25.18, 0.18, 4, 1.85, steel, 6);
    mesh.box(side * 2.79, 1.87, -24.238, 0.1, 3.52, 0.042, mint, 11);
    mesh.box(side * 2.685, 0.22, -25.18, 0.044, 0.42, 1.85, copper, 6);
    mesh.block(side * 2.79, -25.18, 0.18, 1.85);
  }
  mesh.box(0, 4.01, -25.18, 5.72, 0.12, 1.85, steel, 6);
  paving(mesh);
  festoon(mesh, -30.52, 5.2, 0.29);
  festoon(mesh, -37.67, 5.06, -0.25);
  festoon(mesh, -45.61, 4.41, 0.32);
  festoon(mesh, -49.21, 5.75, -0.34);
  for (const signum of sides) for (let i = 0; i < 6; i++) tenement(mesh, signum, i);
  mesh.box(0, 3.94, -25.72, 7.55, 1.38, 0.89, dark, 6);
  mesh.box(0, 3.3, -25.23, 7.42, 0.088, 0.11, mint, 11);
  mesh.box(0, 3.98, -24.22, 5.79, 0.85, 0.12, dark, 6);
  mesh.sign(0, 3.98, -24.148, 5.5, 0.62, 'UNION AVENUE', honey, true);
  mesh.sign(0, 4, -26.18, 4.3, 0.62, 'SOL COURT', mint);
  highway(mesh);
  registry(mesh);
  mesh.block(counter.x, -counter.z, 0.55, 0.55);
  install(mesh, 'Union Avenue');
  express(city, letter, install);
  if (!city.cutData.periods.idle) return;
  const master: Person = {
    id: unionmaster,
    name: 'Iona Vale',
    role: 'Unionmaster',
    outfit: 24,
    lines: ['Every charter starts here, Commander.'],
    track: [[0, counter.z, Math.PI, 'idle', 0]],
  };
  city.people.push(master);
  for (const [i, line] of [
    'The night shift signed this morning.',
    'Run your writs before we cast off.',
    'Last convoy is leaving soon.',
    'I can see our berth from the window.',
  ].entries()) {
    const x = i % 2 ? -0.68 : -2.45,
      z = i < 2 ? 29 : 44;
    city.people.push({
      id: 'avenue-' + i,
      name: 'Porter ' + i,
      role: 'Courier',
      outfit: [11, 21, 26, 24][i]!,
      lines: [line],
      track: postTrack(
        city,
        -1,
        [
          [x, z, 'near', 'idle'],
          [x, z + 11, 'far', 'read'],
        ],
        i * 43,
      ),
    });
  }
}
