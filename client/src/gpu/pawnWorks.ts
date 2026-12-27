// The north half of Pawn is a guarded scrap press. Its trusses span
// the through passage, with one continuous fascia leading to Noa's desk.
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { shopLane, shopDoor, shopWidth } from './marketPlan.ts';
import { finish } from './marketSigns.ts';
import type { Part } from './raumData.ts';
import type { V } from './raumPath.ts';

const centre = -2 * shopLane;
const [plum, body, rose, honey] = finish.tailor;
const copper = '#b97146',
  fire = '#ff723a',
  chalk = '#ffe1ad';
const bed = -0.5;
const radius = shopWidth + 0.19;
const street = -2.62;
const height = 1.197;

function furnace(mesh: DistrictMesh) {
  const x = centre;
  mesh.box(x, 1.95, 1.831, radius * 2, 3.9, 0.334, plum, metal);
  mesh.box(x, 1.79, 1.571, 3.61, 3.35, 0.327, iron, metal);
  mesh.box(x, 1.72, 1.313, 2.82, 2.42, 0.191, coal, metal);
  for (let i = 0; i < 12; i++) {
    const across = x - 1.21 + i * 0.22;
    mesh.box(across, 1.78, 1.171, 0.131, 2.12, 0.161, i % 3 ? fire : honey, glow);
  }
  for (let i = 0; i < 6; i++) mesh.box(x, 0.741 + i * 0.372, 1.056, 2.813, 0.092, 0.135, iron, metal);
  for (const sign of sides) {
    mesh.tube([x + sign * 1.59, 0.11, 1.13], [x + sign * 1.59, 3.65, 1.13], 0.135, copper, metal, 8);
    mesh.box(x + sign * 1.14, 1.922, bed, 0.353, 3.839, 0.887, body, metal);
    mesh.box(x + sign * 1.14, 1.924, bed - 0.448, 0.191, 3.613, 0.104, steel, metal);
    mesh.box(x + sign * 1.14, 2.723, bed - 0.508, 0.073, 1.453, 0.036, honey, glow);
    mesh.tube([x + sign * 0.798, 1.162, bed], [x + sign * 0.798, 3.654, bed], 0.092, steel, metal, 8);
    for (let i = 0; i < 5; i++) {
      mesh.box(x + sign * 1.83, 0.37 + i * 0.543, 1.65, 0.512, 0.312, 0.56, body, metal);
      mesh.box(x + sign * 1.83, 0.419 + i * 0.543, 1.35, 0.328, 0.054, 0.06, honey, glow);
    }
  }
  mesh.box(x, 0.55, bed, 2.59, 1.1, 1.29, plum, metal);
  mesh.box(x, 1.127, bed, 2.521, 0.14, 1.384, steel, metal);
  mesh.box(x, 3.361, bed, 2.469, 0.636, 1.072, plum, metal);
  mesh.box(x, 3.252, bed - 0.545, 1.897, 0.079, 0.049, honey, glow);
  mesh.lamp(x, 1.94, 0.476, 3.62, fire, 2.1);
  // Feed rollers and captive bales lead into the hot die.
  for (let i = 0; i < 13; i++) {
    const z = bed - 0.804 - i * 0.089;
    mesh.tube([x - 0.798, 0.95, z], [x + 0.798, 0.95, z], 0.043, i % 3 ? steel : brass, metal, 6);
  }
  for (const sign of sides) {
    mesh.box(x + sign * 0.83, 0.868, bed - 1.26, 0.125, 0.286, 1.413, body, metal);
    for (let i = 0; i < 3; i++) {
      mesh.box(x + sign * 0.314, 1.036 + i * 0.081, bed - 1.367, 0.534, 0.078, 0.754, i % 2 ? brass : steel, metal);
    }
    mesh.box(x + sign * 0.314, 1.134, bed - 1.367, 0.089, 0.289, 0.778, iron, metal);
  }
}

// A striped, low barrier keeps the street open across the loading apron, and its twin the
// through passage. Each stands just inside its edge of the wall that stops a walker.
function barrier(mesh: DistrictMesh, edge: 'street' | 'passage', middle: number) {
  const point = (along: number, y: number, inset: number): V =>
    edge === 'street' ? [along, y, street + inset] : [centre + radius - inset, y, along];
  const box = (along: number, y: number, inset: number, [w, h, depth]: V, color: string, mat = metal) => {
    const [across, , deep] = point(along, y, inset);
    if (edge === 'street') mesh.box(across, y, deep, w, h, depth, color, mat);
    else mesh.box(across, y, deep, depth, h, w, color, mat);
  };
  for (let i = -2; i <= 2; i++) {
    box(middle + i * 0.968, 0.597, 0.16, [0.13, 1.19, 0.16], iron);
    box(middle + i * 0.968, 1.169, 0.16, [0.163, 0.139, 0.183], honey, glow);
  }
  for (const y of [0.31, 1.01]) box(middle, y, 0.155, [4.211, 0.09, 0.107], copper);
  box(middle, 0.676, 0.108, [4.094, 0.456, 0.148], coal);
  for (let i = 0; i < 16; i++) {
    const left = middle - 2.011 + i * 0.249;
    mesh.sheet(
      point(left, 0.497, 0.027),
      point(left + 0.107, 0.497, 0.027),
      point(left + 0.248, 0.843, 0.027),
      point(left + 0.141, 0.843, 0.027),
      honey,
      glow,
    );
  }
}

export function sortingFloor(mesh: DistrictMesh, high: number) {
  const x = centre,
    outer = x - radius + 0.095;
  const length = 2.01 - shopDoor,
    mid = (2.01 + shopDoor) / 2;
  mesh.box(x, 0.012, mid, 2 * radius, 0.024, length, iron, metal);
  mesh.box(outer, high / 2, mid, 0.19, high, length, body, metal);
  mesh.block(outer, mid, 0.19, length);
  mesh.block(x, (street + 2.16) / 2, radius * 2, 2.16 - street);
  // The heat shield wraps the open edge and ties the furnace into the canopy.
  for (const edge of [shopDoor + 0.135, 1.873]) {
    mesh.box(outer, high / 2, edge, 0.354, high, 0.269, plum, metal);
    for (const y of [0.212, 1.33, 2.878, high - 0.126]) mesh.box(outer, y, edge, 0.396, 0.179, 0.32, copper, metal);
  }
  for (const y of [0.152, high - 0.13]) mesh.box(outer, y, mid, 0.283, 0.247, length, iron, metal);
  for (let i = 0; i < 6; i++) {
    const z = mid - 2.17 + i * 0.866;
    mesh.box(outer - 0.124, 0.744, z, 0.113, 0.823, 0.772, plum, metal);
    for (let j = 0; j < 3; j++) mesh.box(outer - 0.19, 0.579 + j * 0.158, z, 0.08, 0.077, 0.598, rose, metal);
  }
  for (const y of [1.048, 2.82])
    mesh.tube([outer + 0.211, y, shopDoor + 0.21], [outer + 0.211, y, 1.658], 0.068, copper, metal, 8);
  mesh.box(outer + 0.138, 1.79, shopDoor + 0.701, 0.174, 0.851, 0.584, plum, metal);
  for (let i = 0; i < 4; i++)
    mesh.box(
      outer + 0.252,
      1.569 + i * 0.131,
      shopDoor + 0.701,
      0.075,
      0.055,
      0.357,
      i < 3 ? honey : steel,
      i < 3 ? glow : metal,
    );
  mesh.box(outer - 0.164, 2.12, mid, 0.185, 1.392, 4.775, plum, metal);
  for (let i = 0; i < 14; i++) {
    const z = mid - 2.1 + i * 0.317;
    mesh.box(outer - 0.285, 2.12, z, 0.074, 1.128, 0.183, i % 4 ? iron : fire, i % 4 ? metal : glow);
  }
  for (const sign of sides) {
    mesh.box(outer - 0.192, 2.13 + sign * 0.734, mid, 0.236, 0.091, 5.067, copper, metal);
    const axle = x + sign * 1.969;
    mesh.box(axle, high * 0.48, -2.372, 0.251, high * 0.96, 0.364, body, metal);
    mesh.beam([axle, 2.69, -2.372], [axle - sign * 0.797, 3.7, -2.372], 0.158, rose, metal);
    mesh.box(axle, 2.123, -2.569, 0.104, 1.3, 0.057, honey, glow);
    mesh.tube([axle, high - 0.32, 1.83], [axle, high - 0.32, shopDoor], 0.109, copper, metal, 8);
  }
  // Pressure gauges sit on the cold side of the shield. The capillary
  // lines run to the two copper headers above and below the service panel.
  const panel = outer + 0.14;
  mesh.box(panel, 1.935, -3.11, 0.134, 0.988, 1.043, plum, metal);
  for (const sign of sides) {
    const z = -3.11 + sign * 0.237;
    mesh.tube([panel, 1.048, z], [panel, 2.82, z], 0.045, steel, metal, 6);
    mesh.tube([panel + 0.047, 2.012, z], [panel + 0.122, 2.012, z], 0.204, copper, metal, 10);
    mesh.tube([panel + 0.119, 2.012, z], [panel + 0.133, 2.012, z], 0.163, chalk, metal, 10);
    mesh.beam([panel + 0.144, 1.974, z], [panel + 0.144, 2.1, z + sign * 0.078], 0.023, coal);
    mesh.box(panel + 0.078, 1.692, z, 0.067, 0.07, 0.319, sign === 1 ? honey : fire, glow);
  }
  barrier(mesh, 'street', x);
  barrier(mesh, 'passage', -0.474);
  for (let i = 0; i < 4; i++) mesh.box(x, 0.031, -2.84 - i * 0.467, 3.93, 0.014, 0.085, i === 0 ? copper : coal, metal);
  furnace(mesh);
  // The roof runs over the central service lane. Keep its entire floor clear.
  const span = 2 * shopLane,
    centreX = x + span / 2 - radius;
  mesh.box(centreX, high - 0.143, mid, span, 0.286, length, plum, metal);
  mesh.box(centreX, high - 0.314, shopDoor - 0.118, span, 0.491, 0.373, body, metal);
  for (const y of [high - 0.074, high - 0.599])
    mesh.box(centreX, y, shopDoor - 0.32, span, 0.079, 0.128, copper, metal);
  for (let i = 0; i < 12; i++) {
    const start = x - radius + (i * span) / 12;
    mesh.beam(
      [start, high - 0.537, shopDoor - 0.325],
      [start + span / 12, high - 0.122, shopDoor - 0.325],
      0.059,
      i % 3 ? iron : rose,
      metal,
    );
  }
  for (let i = 0; i < 3; i++) {
    const z = -3.97 + i * 1.42;
    for (const sign of sides) mesh.box(x + sign * 1.449, high - 0.462, z, 0.078, 0.447, 0.148, iron, metal);
    mesh.box(x, high - 0.674, z, 3.727, 0.131, 0.286, iron, metal);
    mesh.box(x, high - 0.764, z, 3.48, 0.069, 0.178, chalk, glow);
    mesh.box(-shopLane, high - 0.259, -3.97 + i * 2.49, 1.31, 0.093, 0.19, honey, glow);
  }
  mesh.lamp(-shopLane, 2.93, -3.97, 3.71, honey, 1.04);
  mesh.lamp(x, 2.67, -3.22, 3.63, chalk, 1.15);
  // Roof heat exchangers, tied back to the furnace stack.
  for (const sign of sides) {
    const vent = x + sign * 0.841;
    mesh.box(vent, high + 0.241, -1.771, 1.329, 0.524, 2.731, iron, metal);
    for (let i = 0; i < 5; i++)
      mesh.box(
        vent,
        high + 0.112 + i * 0.078,
        -3.148,
        1.076,
        0.039,
        0.063,
        i === 1 ? fire : steel,
        i === 1 ? glow : metal,
      );
    const top = high + (sign === 1 ? 1.484 : 1.983);
    mesh.tube([vent, high, -1.111], [vent, top, -1.111], 0.318, plum, metal, 10);
    for (const y of [high + 0.65, top - 0.22, top])
      mesh.tube([vent, y - 0.076, -1.111], [vent, y, -1.111], 0.354, copper, metal, 10);
  }
}

// A short compression stroke, a pause on the bed and a slow return.
// The moving head always stays behind the same fixed safety rail.
export function pressHead(mesh: DistrictMesh): Part['track'] {
  mesh.box(centre, 2.312, bed, 1.302, 0.396, 1.034, body, metal);
  mesh.box(centre, 2.064, bed, 1.32, 0.1, 1.048, steel, metal);
  mesh.box(centre, 2.231, bed - 0.534, 1.262, 0.062, 0.05, honey, glow);
  mesh.tube([centre, 2.51, bed], [centre, 3.92, bed], 0.262, steel, metal, 10);
  for (const sign of sides) mesh.box(centre + sign * 0.788, 2.295, bed, 0.273, 0.328, 0.45, copper, metal);
  const stroke = height - 2.014;
  return Array.from({ length: 64 }, (_point, i) => [0, stroke * Math.max(0, Math.min(i / 5, 1, (34 - i) / 16)), 0, 0]);
}
