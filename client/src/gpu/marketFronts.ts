// The high edge of each built-in shop sign is also the datum for its roof.
// All four doors open onto the court at local -Z. Keep the shared alley open.
import type { MarketId } from '../platform/market.ts';
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { finish } from './marketSigns.ts';
import type { City } from './raumData.ts';
import type { V } from './raumPath.ts';
import { drapery } from './marketDrapery.ts';

const roof = { black: 3.12, convenience: 2.95, armory: 2.99, tailor: 3.21 };
const ivory = '#f0e9cd';
const enamel = '#b7d7be';
const rubber = '#171924';

// Restore the existing pendant at the end of its cord. Its halo and lamp
// are baked in the city, separate from the physical shade.
function pendant(mesh: DistrictMesh, id: MarketId, high: number) {
  const [base, body, trim, light] = finish[id];
  const x = (id === 'convenience' || id === 'armory' ? -1 : 1) * 1.58;
  const y = high - 0.852;
  const z = -0.24;
  mesh.tube([x, high + 0.2, z], [x, y + 0.19, z], 0.015, rubber, metal, 6);
  mesh.tube([x, y + 0.13, z], [x, y + 0.22, z], 0.062, steel, metal, 6);
  const radius = id === 'tailor' ? 0.102 : 0.082;
  mesh.tube([x, y - 0.11, z], [x, y + 0.137, z], radius, light, glow);
  for (const side of sides) {
    mesh.tube([x, y + 0.13 * side - 0.024, z], [x, y + 0.13 * side + 0.024, z], 0.134, base);
    mesh.box(x + side * 0.096, y, z - 0.063, 0.021, 0.26, 0.028, trim, metal);
  }
  if (id === 'tailor') {
    mesh.tube([x, y - 0.22, z], [x, y - 0.15, z], 0.035, brass);
  } else {
    mesh.tube([x, y + 0.113, z], [x, y + 0.17, z], 0.15, body);
    if (id === 'black') mesh.tube([x, y - 0.01, z], [x, y + 0.012, z], 0.118, iron);
  }
  for (const side of sides) mesh.box(1.94 * side, high - 0.39, -1.12, 0.095, 0.84, 0.12, trim, metal);
}

// Rubber threshold and the short inlaid ways at either side of the plaza seam.
// These are floor finishes, not steps. Leave the pavement centre strip exposed.
function threshold(mesh: DistrictMesh, id: MarketId) {
  const [base, body, trim, accent] = finish[id];
  for (const sign of sides) {
    const x = 0.535 * sign;
    if (id === 'black') {
      mesh.box(x, 0.011, -1.31, 0.575, 0.008, 1.52, base, metal);
      for (let j = 0; j < 7; j++)
        mesh.box(x, 0.019, -0.71 - j * 0.199, 0.475, 0.006, 0.09, j % 3 === 1 ? trim : '#af783c', metal, -sign * 0.29);
    } else if (id === 'armory') {
      mesh.box(0.755 * sign, 0.012, -1.66, 0.068, 0.008, 2.19, trim, metal);
      for (let j = 0; j < 3; j++)
        mesh.box(0.47 * sign, 0.016, -1.64 - j * 0.308, 0.46, 0.006, 0.095, brass, metal, 0.51 * sign);
    } else if (id === 'convenience') {
      mesh.box(x, 0.013, -1.29, 0.535, 0.008, 1.39, body, 2);
      for (const edge of [-0.222, 0.222]) mesh.box(x + edge, 0.02, -1.29, 0.022, 0.005, 1.37, enamel);
      mesh.box(x, 0.021, -1.61, 0.32, 0.006, 0.1, ivory);
      mesh.box(x, 0.021, -1.61, 0.1, 0.006, 0.32, ivory);
    } else {
      mesh.box(x, 0.011, -1.59, 0.581, 0.009, 2.12, body, 2);
      for (const edge of [-0.243, 0.243]) mesh.box(x + edge, 0.018, -1.59, 0.027, 0.005, 2.1, brass, 2);
      for (let j = 0; j < 7; j++) {
        const z = -0.74 - j * 0.274;
        mesh.box(x, 0.019, z, 0.174, 0.006, 0.174, j % 2 ? trim : base, 2, Math.PI / 4);
        mesh.box(x, 0.024, z, 0.076, 0.004, 0.076, accent, 2, Math.PI / 4);
      }
    }
  }
}

// A stacked freight hatch. The crooked overhead frame carries the warning
// beacons, exhaust and a caged sign. The shutter stops above the clerk.
function freight(city: City, mesh: DistrictMesh, high: number) {
  const [base, red, trim, light] = finish.black;
  mesh.box(0, high + 0.26, -0.49, 3.98, 0.43, 1.16, red, metal);
  for (let i = -8; i <= 8; i++) mesh.box(i * 0.219, high + 0.29, -1.082, 0.107, 0.375, 0.07, '#4b2929', metal);
  mesh.box(0, high + 0.5, -0.5, 4.07, 0.097, 1.3, coal, metal);
  for (const side of sides) {
    const x = side * 1.855;
    mesh.box(x, high + 0.3, -0.56, 0.22, 0.56, 1.3, iron, metal);
    mesh.box(x, high + 0.31, -1.232, 0.147, 0.116, 0.031, brass);
    mesh.box(x, high + 0.67, -0.76, 0.183, 0.226, 0.18, coal);
    mesh.tube([x, high + 0.761, -0.76], [x, high + 0.91, -0.76], 0.076, '#ff441c', glow);
    // Container locks and bridge plates at the hatch.
    mesh.box(x, 1.55, -0.418, 0.175, 1.992, 0.216, red, metal);
    for (const y of [0.37, 0.74, 1.17, 1.93, 2.14]) {
      mesh.box(x, y, -0.475, 0.247, 0.099, 0.129, iron, metal);
    }
    mesh.tube([x, 0.186, -0.503], [x, 2.18, -0.503], 0.031, steel, metal, 6);
    mesh.box(x - side * 0.102, 0.69, -0.503, 0.212, 0.059, 0.064, brass, metal);
    mesh.beam([side * 1.978, 2.17, -1.143], [side * 1.935, 1.794, -0.407], 0.118, red);
  }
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
  // A tilted lever, segmented shell and split safety ring, built into a red octagon.
  const x = 0.56,
    y = high + 0.714;
  mesh.tube([x, y, -1.14], [x, y, -1.29], 0.742, coal, metal, 8);
  mesh.tube([x, y, -1.287], [x, y, -1.322], 0.681, trim, glow, 8);
  mesh.tube([x, y, -1.32], [x, y, -1.35], 0.631, base, metal, 8);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const cut = i !== 0 && j !== 0;
      mesh.box(
        x + j * (cut ? 0.157 : 0.18),
        y - 0.127 + i * 0.16,
        -1.374,
        cut ? 0.105 : 0.148,
        0.126,
        0.056,
        light,
        glow,
      );
    }
  mesh.box(x, y + 0.158, -1.374, 0.24, 0.134, 0.055, trim, glow);
  mesh.box(x + 0.093, y + 0.263, -1.374, 0.435, 0.06, 0.055, ivory, glow);
  mesh.beam([x + 0.298, y + 0.261, -1.374], [x + 0.411, y - 0.072, -1.374], 0.058, ivory, glow);
  for (let i = 0; i < 8; i++) {
    const arc = (j: number): V => [
      x - 0.2 + 0.132 * Math.cos((j * Math.PI) / 4),
      y + 0.352 + 0.132 * Math.sin((j * Math.PI) / 4),
      -1.377,
    ];
    mesh.beam(arc(i), arc(i + 1), 0.046, ivory, glow);
  }
  for (let j = 0; j < 3; j++)
    mesh.box(-0.841, 2.252 - 0.101 * j, -0.632, 2.027, 0.093, 0.09, j === 2 ? red : iron, metal);
  for (let j = 0; j < 8; j++)
    mesh.beam([-1.76 + j * 0.25, 2.01, -0.689], [-1.68 + j * 0.25, 2.09, -0.689], 0.051, brass);
  for (let i = 0; i < 8; i++) mesh.box(1.941, 1.26 + i * 0.142, 0.95, 0.072, 0.082, 2.4, red, metal);
  mesh.lamp(1.47, 1.9, 0.56, 2.39, '#ff4820', 1.23);
  mesh.lamp(-1.45, 2.43, -0.61, 1.95, '#ff8636', 0.65);
}

// A mint and enamel dispensary. A growing tray sits on either side of the
// illuminated field cross. The original greenhouse sprays water the trays.
function dispensary(city: City, mesh: DistrictMesh, high: number) {
  const [, green, trim, mint] = finish.convenience;
  mesh.box(0, high + 0.181, -0.595, 4.05, 0.336, 1.23, enamel, metal);
  mesh.box(0, high + 0.211, -1.224, 4.06, 0.065, 0.038, green);
  mesh.box(0, high + 0.353, -0.61, 4.112, 0.071, 1.283, green, metal);
  for (const side of sides) {
    const x = side * 1.91;
    mesh.box(x, 1.665, -0.401, 0.195, 1.456, 0.193, enamel, metal);
    mesh.box(x, 1.593, -0.511, 0.073, 0.886, 0.023, mint, glow);
    mesh.box(x, 0.53, -0.414, 0.181, 0.936, 0.225, green);
    for (const y of [1.079, 2.06]) mesh.box(x, y, -0.467, 0.209, 0.131, 0.135, green, metal);
    mesh.box(1.28 * side, high + 0.451, -0.636, 1.37, 0.224, 0.783, green);
    mesh.box(1.28 * side, high + 0.57, -0.636, 1.39, 0.067, 0.81, trim, metal);
    const rim = high + 0.6035;
    mesh.box(1.28 * side, rim, -0.636, 1.28, 0.026, 0.69, '#45382f', 4);
    for (let j = 0; j < 4; j++) {
      const along = (0.794 + j * 0.31) * side;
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
  // Original pendant ties on the inner side carry the suspended supply rail.
  mesh.box(1.165, high + 0.196, 0.43, 1.23, 0.337, 0.113, green);
  mesh.box(1.164, 2.414, 0.43, 1.237, 0.148, 0.139, enamel, metal);
  mesh.box(1.164, 2.343, 0.402, 1.13, 0.052, 0.103, mint, glow);
  // Return the irrigation cards to their original local lanes, now on the roof.
  mesh.tube([-1.823, high + 0.58, -0.777], [-1.823, high + 1, -0.777], 0.043, steel);
  mesh.tube([-1.826, high + 1, -0.777], [-0.741, high + 1, -0.777], 0.038, steel);
  let tap = 0;
  for (const mover of city.movers) {
    if (mover.name !== 'market.spray') continue;
    const x = -1.641 + tap++ * 0.391;
    mesh.box(x, high + 0.951, -0.777, 0.094, 0.086, 0.093, brass);
    const anchor = mesh.world(x, high + 0.817, -0.777);
    const first = mover.pts[0]!;
    const shift: V = [anchor[0] - first[0], anchor[1] - first[1], anchor[2] - first[2] + 0.026];
    for (const point of mover.pts) for (let axis = 0; axis < 3; axis++) point[axis]! += shift[axis]!;
  }
  mesh.lamp(0, high + 0.66, -1.445, 2.7, mint, 0.66);
  mesh.lamp(1.16, 2.21, 0.45, 2.13, '#68ffd6', 0.96);
}

// A pair of bolted lifting jacks, an overhead trolley and a forged anvil.
// The public workbench stays neutral until the seller checks the commander's pledge.
function gunsmith(mesh: DistrictMesh, high: number) {
  const [base, navy, blue, amber] = finish.armory;
  const gold = '#d68839';
  for (const sign of sides) {
    const x = sign * 1.811;
    mesh.box(x, 1.508, -0.405, 0.279, 1.166, 0.223, navy, metal);
    mesh.box(x, 0.587, -0.415, 0.312, 0.8, 0.226, iron, metal);
    for (const edge of sides) {
      mesh.box(x + 0.118 * edge, 1.48, -0.521, 0.029, 1.028, 0.036, blue, metal);
      mesh.box(x + 0.104 * edge, 0.523, -0.522, 0.046, 0.483, 0.032, steel, metal);
    }
    for (let j = 0; j < 4; j++)
      mesh.box(x, 1.362 + 0.087 * j, -0.52, 0.171, 0.035, 0.03, j === 3 ? amber : base, j === 3 ? glow : metal);
    mesh.beam([x, 1.826, -0.433], [x, 2.235, -1.168], 0.197, navy);
    mesh.beam([sign * 1.66, 1.826, -0.433], [sign * 1.66, 2.235, -1.168], 0.047, amber, glow);
    mesh.box(x, high - 0.384, -1.188, 0.335, 0.945, 0.202, navy, metal);
    mesh.box(x, high - 0.384, -1.301, 0.21, 0.763, 0.031, iron, metal);
    for (const y of [high - 0.69, high - 0.102]) mesh.tube([x, y, -1.31], [x, y, -1.345], 0.062, steel, metal, 6);
    // Side cabinet, three steel drawers and a pair of handles.
    mesh.box(1.923 * sign, 1.174, 1.21, 0.166, 2.269, 1.402, navy, metal);
    for (let j = 0; j < 3; j++) {
      mesh.box(1.817 * sign, 1.211 + j * 0.28, 1.239, 0.073, 0.255, 1.194, iron, metal);
      mesh.box(1.77 * sign, 1.248 + j * 0.28, 1.239, 0.055, 0.043, 0.487, steel);
    }
    mesh.box(x, high + 0.406, -0.635, 0.324, 0.874, 0.809, navy, metal);
    mesh.box(x, high + 0.372, -1.062, 0.2, 0.599, 0.079, base, metal);
    mesh.tube([x, high + 0.077, -1.122], [x, high + 0.679, -1.122], 0.053, steel, metal);
    for (const y of [0.176, 0.621]) mesh.box(x, high + y, -1.104, 0.249, 0.13, 0.249, gold, metal);
    for (let j = 0; j < 4; j++) {
      const start = sign * (0.777 + j * 0.201);
      mesh.beam([start, high + 0.622, -1.176], [start + sign * 0.137, high + 0.833, -1.176], 0.089, brass);
    }
    mesh.box(sign * 1.181, high + 0.625, -1.01, 0.99, 0.302, 0.25, coal, metal);
    mesh.beam([x, high + 0.069, -0.913], [sign * 0.963, high + 0.601, -0.913], 0.113, blue);
    mesh.box(sign * 1.089, high + 0.118, -1.163, 1.044, 0.036, 0.134, '#c4eaff', glow);
  }
  mesh.box(0, high + 0.844, -0.845, 4.084, 0.144, 0.639, blue, metal);
  mesh.box(0, high + 0.724, -0.891, 3.651, 0.217, 0.502, base, metal);
  mesh.box(0, high + 0.016, -1.155, 4.082, 0.136, 0.152, navy, metal);
  // The crest is a steel-edged hexagonal work plate with a lit, tapered horn.
  const y = high + 0.705;
  mesh.tube([0, y, -1.043], [0, y, -1.286], 0.862, navy, metal, 6);
  mesh.tube([0, y, -1.28], [0, y, -1.323], 0.781, blue, glow, 6);
  mesh.tube([0, y, -1.319], [0, y, -1.368], 0.733, base, metal, 6);
  const z = -1.39;
  mesh.box(0, y + 0.23, z, 1.059, 0.125, 0.064, amber, glow);
  mesh.sheet([-0.471, y + 0.17, z], [0.466, y + 0.17, z], [0.19, y - 0.075, z], [-0.228, y - 0.075, z], amber, glow);
  mesh.box(-0.055, y - 0.097, z, 0.365, 0.128, 0.034, amber, glow);
  mesh.sheet([-0.237, y - 0.144, z], [0.12, y - 0.144, z], [0.271, y - 0.291, z], [-0.366, y - 0.291, z], amber, glow);
  mesh.box(-0.047, y - 0.33, z, 0.783, 0.088, 0.052, amber, glow);
  mesh.box(0, 2.159, -0.898, 2.832, 0.08, 0.23, base, metal);
  for (const sign of sides) {
    mesh.box(1.31 * sign, 2.204, -0.89, 0.076, 0.231, 0.201, steel);
    mesh.box(1.082 * sign, 2.114, -0.939, 0.564, 0.037, 0.19, '#c4e5ff', glow);
  }
  mesh.lamp(-1.48, 1.93, 0.519, 2.84, '#7fbfff', 0.94);
  mesh.lamp(1.29, 1.936, 0.067, 1.77, '#ffc461', 0.74);
}

export function marketFront(city: City, mesh: DistrictMesh, id: MarketId) {
  const high = roof[id];
  pendant(mesh, id, high);
  threshold(mesh, id);
  switch (id) {
    case 'black':
      freight(city, mesh, high);
      break;
    case 'convenience':
      dispensary(city, mesh, high);
      break;
    case 'armory':
      gunsmith(mesh, high);
      break;
    case 'tailor':
      drapery(mesh, high);
      break;
  }
}
