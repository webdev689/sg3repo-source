// The square has a single open pavilion. Local -Z looks toward the memorial.
// The tool chest, live samples and fitting rail share the original desk origin.
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { shopDoor, shopWidth } from './marketPlan.ts';
import { finish } from './marketSigns.ts';
import { streetCase, freightLock } from './marketService.ts';
import { shopRoof } from './marketRoofs.ts';
import { canopy, jewel } from './atelierCanopy.ts';
import type { City } from './raumData.ts';
import type { V } from './raumPath.ts';

const [base, body, trim, mint] = finish.atelier;
const warm = '#ffd98f',
  jade = '#1c7776',
  oxblood = '#883b40';

// Gathered cloth with a split hem. The colour and folds are visible on the inside too.
function drape(mesh: DistrictMesh, side: number) {
  const x = side * 2.061;
  const stitch = (column: number, row: number): V => {
    const progress = column / 8;
    const half = [0.53, 0.43, 0.192, 0.327, 0.381][row]!;
    const depth = [-5.051, -5.101, -4.93, -5.06, -5.215][row]!;
    const y = [3.085, 2.355, 1.352, 0.57, 0.358 + 0.161 * (1 - Math.abs(2 * progress - 1))][row]!;
    return [x + side * ((2 * progress - 1) * half + (row === 2 ? 0.079 : 0)), y, depth + (column % 2 ? 0.028 : -0.065)];
  };
  for (let i = 0; i < 8; i++) {
    for (let row = 0; row < 4; row++) {
      const color = i === 0 || i === 7 ? trim : i % 2 ? jade : '#155963';
      mesh.sheet(stitch(i, row), stitch(i + 1, row), stitch(i + 1, row + 1), stitch(i, row + 1), color);
    }
    mesh.beam(stitch(i, 4), stitch(i + 1, 4), 0.038, brass);
  }
  mesh.tube([x - side * 0.597, 3.11, -5.055], [x + side * 0.597, 3.11, -5.055], 0.055, trim);
  mesh.box(x + side * 0.07, 1.36, -5.01, 0.456, 0.117, 0.102, brass, metal);
  jewel(mesh, x + side * 0.07, 1.367, -5.087, 0.171);
  const tip = x + 0.089 * side;
  mesh.beam([tip, 1.32, -5.079], [tip, 0.941, -5.243], 0.021, brass);
  mesh.tube([tip, 0.778, -5.243], [tip, 0.968, -5.243], 0.048, warm, 2, 6);
  for (const edge of sides) {
    const point: V = [x + edge * 0.205, 2.399, -5.219];
    for (const sign of sides) mesh.beam(point, [x, 2.399 + sign * 0.378, -5.219], 0.037, warm, metal);
  }
  jewel(mesh, x, 2.399, -5.224, 0.272);
}

function lantern(mesh: DistrictMesh, x: number, z: number, top: number) {
  const end = top - 0.56;
  mesh.tube([x, top, z], [x, end + 0.249, z], 0.022, brass, metal, 6);
  mesh.tube([x, end - 0.22, z], [x, end + 0.22, z], 0.118, warm, glow, 6);
  for (const sign of sides) {
    const y = end + sign * 0.218;
    mesh.tube([x, y - 0.042, z], [x, y + 0.042, z], 0.161, trim, metal, 6);
    mesh.tube([x, y + sign * 0.04, z], [x, y + sign * 0.098, z], 0.091, coal, metal, 6);
  }
  for (let edge = 0; edge < 6; edge++) {
    const barX = x + 0.117 * Math.sin((edge * Math.PI) / 3),
      barZ = z + 0.117 * Math.cos((edge * Math.PI) / 3);
    mesh.box(barX, end, barZ, 0.024, 0.403, 0.021, iron, metal);
  }
}

function portal(mesh: DistrictMesh, side: number) {
  const x = side * 2.06,
    z = shopDoor - 0.084;
  mesh.block(x, z - 0.109, 0.858, 0.875);
  mesh.tube([x, 0.016, z], [x, 0.41, z], 0.414, iron, metal, 8);
  mesh.tube([x, 0.412, z], [x, 3.41, z], 0.146, body, metal, 8);
  for (const y of [0.355, 0.518, 1.312, 2.76, 3.28]) {
    const w = y < 0.4 ? 0.421 : 0.195;
    mesh.tube([x, y, z], [x, y + 0.075, z], w, trim, metal, 8);
  }
  mesh.beam([x, 2.44, z], [x, 3.09, -5.1], 0.093, trim);
  mesh.beam([x, 3.03, z], [side * 1.276, 3.114, -5.04], 0.075, brass);
  lantern(mesh, side * 1.33, -5.02, 3.135);
  drape(mesh, side);
}

// A free standing rack is only as deep as its shelves. The openings at either end
// are genuine sight lines through the folds, with no continuous room shell.
function gallery(mesh: DistrictMesh, side: number) {
  const z = -2.35,
    wall = shopWidth + 0.008;
  // Recess the street cases into the rack. Even the brass lips stay inside the
  // 2.49 m envelope, keeping the 34 cm walking clearance on the Saturnian lane.
  mesh.block(side * 2.049, z, 0.882, 2.912);
  mesh.box(side * wall, 1.33, z, 0.047, 2.66, 2.765, body, metal);
  for (const edge of sides) {
    const end = z + edge * 1.389;
    mesh.box(side * wall, 1.57, end, 0.189, 3.14, 0.142, base, metal);
    mesh.box(side * (wall + 0.1), 1.257, end, 0.033, 2.051, 0.078, trim, metal);
    mesh.beam([side * wall, 2.41, end], [side * 2.55, 3.3, end], 0.115, trim);
    mesh.beam([side * wall, 2.65, end], [side * 1.627, 3.565, end], 0.099, iron);
    streetCase(mesh, 'atelier', side * (wall + 0.008), z + edge * 0.631, edge === side);
    mesh.box(side * 2.303, 0.344, z + edge * 0.622, 0.36, 0.357, 1.222, base, metal);
  }
  mesh.box(side * 2.365, 2.297, z, 0.208, 0.636, 3.054, base, metal);
  mesh.marketPanel('awning', 2.294, z, 2.941, 0.543, false, side * 2.478);
  for (const edge of sides) {
    mesh.box(side * 2.414, 2.304 + edge * 0.31, z, 0.224, 0.042, 3.045, trim, metal);
    mesh.box(side * 2.119, 2.611, z + edge * 1.08, 0.475, 0.058, 0.078, iron);
  }
  mesh.lamp(side * 1.22, 2.32, z, 2.55, '#ffe3bd', 0.92);
  mesh.lamp(side * 2.889, 2.15, z, 2.725, mint, 0.74);
}

function booth(mesh: DistrictMesh) {
  mesh.block(0, 0.82, 4.412, 2.68);
  mesh.box(0, 1.661, 1.932, 4.083, 3.305, 0.219, base, metal);
  mesh.box(0, 1.345, 2.06, 2.4, 2.651, 0.079, iron, metal);
  for (let i = 0; i < 13; i++) mesh.box(0, 0.126 + i * 0.187, 2.097, 1.667, 0.101, 0.052, body, metal);
  freightLock(mesh, 'atelier', 1.995);
  mesh.marketPanel('awning', 2.934, 2.046, 3.41, 0.631, true);
  for (const side of sides) {
    const x = side * 2.082;
    mesh.box(x, 0.602, 0.712, 0.34, 1.204, 2.303, body, metal);
    mesh.box(x, 1.223, 0.731, 0.401, 0.048, 2.289, trim, metal);
    for (const z of [-0.313, 1.873]) {
      // Stop the upright below the lowest fold. A short brace carries the bow from inside the canvas.
      mesh.tube([x, 0, z], [x, 3.22, z], 0.13, iron, metal, 8);
      mesh.beam([x, 3.164, z], [side * 1.301, 3.637, z], 0.077, iron, metal);
      for (const y of [0.178, 1.169, 2.633, 3.135]) mesh.tube([x, y, z], [x, y + 0.069, z], 0.157, trim, metal, 8);
      mesh.beam([x, 2.793, z], [side * 1.301, 3.637, z], 0.117, brass);
    }
    // Laced blinds close the staff side at eye level and leave the roof open.
    for (let fold = 0; fold < 8; fold++) {
      const a = -0.34 + fold * 0.276,
        b = a + 0.276;
      const first = x + side * (fold % 2 ? 0.067 : 0),
        next = x + side * (fold % 2 ? 0 : 0.067);
      mesh.sheet(
        [first, 1.178, a],
        [next, 1.178, b],
        [next, 2.792, b],
        [first, 2.792, a],
        fold % 2 ? oxblood : '#9e4742',
      );
    }
    // Cords, brass hooks and a weighted hem on the delivery curtain.
    for (const y of [1.294, 2.671]) {
      mesh.box(side * 2.176, y, 0.762, 0.046, 0.036, 2.193, trim, metal);
      mesh.box(side * 1.993, y, 0.762, 0.038, 0.031, 2.193, trim, metal);
    }
    for (let i = 0; i < 7; i++) {
      const along = -0.143 + i * 0.299;
      mesh.tube([side * 2.052, 2.773, along], [side * 2.052, 2.862, along], 0.042, brass, metal, 6);
      mesh.box(side * 2.262, 0.663, along, 0.054, 0.833, 0.062, iron, metal);
    }
    for (const sign of sides) {
      mesh.beam([side * 2.191, 1.463, 0.762], [side * 2.191, 1.975, 0.762 + sign * 0.319], 0.047, warm, 2);
      mesh.beam([side * 2.191, 2.487, 0.762], [side * 2.191, 1.975, 0.762 + sign * 0.319], 0.047, warm, 2);
    }
    mesh.box(side * 2.195, 1.975, 0.762, 0.041, 0.351, 0.06, brass, metal);
    mesh.box(side * 1.977, 1.907, 1.672, 0.103, 2.82, 0.117, trim, metal);
    mesh.box(side * 1.953, 2.084, 1.601, 0.054, 1.961, 0.041, mint, glow);
    mesh.box(side * 1.612, 1.34, 2.063, 0.734, 2.54, 0.047, body, metal);
    for (let i = 0; i < 5; i++) mesh.box(side * 1.612, 0.65 + i * 0.312, 2.098, 0.52, 0.092, 0.059, trim, metal);
    mesh.beam([x, 2.88, 0.369], [side * 0.97, 3.241, 0.369], 0.076, steel);
  }
  mesh.box(0, 3.192, 0.369, 2.482, 0.119, 0.422, base, metal);
  mesh.box(0, 3.121, 0.369, 2.124, 0.036, 0.335, warm, glow);
  mesh.lamp(0, 2.896, 2.308, 2.12, mint, 0.81);
}

// Cut pile, brass selvedges and a repeat of the jeweller's mark in the runner.
function runner(mesh: DistrictMesh) {
  mesh.box(0, 0.032, -2.442, 1.698, 0.012, 3.712, '#284248', 2);
  for (const side of sides) {
    mesh.box(side * 0.775, 0.041, -2.442, 0.056, 0.005, 3.712, trim, 2);
    mesh.box(side * 0.695, 0.041, -2.442, 0.016, 0.005, 3.712, '#95cbc0', 2);
    for (let i = 0; i < 18; i++) {
      mesh.box(-0.804 + i * 0.0945, 0.042, -2.442 + side * 1.865, 0.051, 0.008, 0.088, i % 4 ? body : trim, 2);
    }
  }
  for (const row of [-1, 0, 1]) {
    const z = -2.442 + row * 1.157;
    for (const sign of sides)
      for (const end of sides) {
        mesh.beam([0, 0.048, z + end * 0.514], [sign * 0.363, 0.048, z], 0.018, trim, 2);
        mesh.beam([0, 0.048, z + end * 0.382], [sign * 0.269, 0.048, z], 0.016, '#779c9a', 2);
      }
    mesh.box(0, 0.046, z, 0.133, 0.011, 0.133, brass, 2, Math.PI / 4);
    for (const sign of sides) mesh.box(sign * 0.53, 0.046, z, 0.064, 0.012, 0.064, trim, 2, Math.PI / 4);
  }
}

export function atelier(city: City, mesh: DistrictMesh) {
  mesh.box(0, 0.007, -1.318, 4.42, 0.014, 6.529, iron, metal);
  runner(mesh);
  booth(mesh);
  for (const side of sides) {
    portal(mesh, side);
    gallery(mesh, side);
    mesh.beam([side * 2.068, 3.096, -4.644], [side * 2.081, 4.459, -4.983], 0.129, body);
    mesh.beam([side * 2.076, 3.37, -4.61], [side * 1.123, 4.459, -4.877], 0.097, trim);
    mesh.box(side * 1.632, 4.409, -4.876, 1.407, 0.128, 0.788, base, metal);
    mesh.beam([side * 2.08, 2.808, -4.69], [side * 2.08, 2.808, 1.871], 0.091, trim);
    for (const z of [-3.51, -1.082]) {
      mesh.beam([side * 2.08, 2.808, z], [side * 1.256, 3.367, z], 0.065, trim);
      lantern(mesh, side * 1.537, z, 3.304);
    }
  }
  canopy(mesh);
  mesh.atDepth(shopDoor + 0.36, () => shopRoof(city, mesh, 'atelier', 4.09));
}
