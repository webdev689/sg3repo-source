// Market worktops face the memorial. Local X goes across the shop, Z toward its back wall.
import type { MarketId } from '../../../shared/crew/market.ts';
import type { DistrictMesh } from './districtMesh.ts';
import { finish } from './marketSigns.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';

const ivory = '#fce7b2';
function casework(mesh: DistrictMesh, x: number, y: number, width: number, trim: string) {
  mesh.box(x, y + 0.1, 0, width, 0.2, 0.56, coal, metal);
  mesh.box(x, y + 0.18, 0, width + 0.012, 0.035, 0.58, trim, metal);
  for (const edge of sides) {
    mesh.box(x + edge * (width / 2 - 0.06), y + 0.1, -0.296, 0.054, 0.17, 0.04, steel);
    mesh.box(x + edge * 0.085, y + 0.083, -0.293, 0.03, 0.09, 0.041, iron);
  }
  mesh.box(x, y + 0.11, -0.314, 0.18, 0.03, 0.028, steel);
}

function firstAid(mesh: DistrictMesh) {
  const [, green, trim, mint] = finish.convenience;
  for (const side of sides) {
    const x = side * 1.29;
    casework(mesh, x, 1.069, 1.1, trim);
    for (let j = 0; j < 2; j++) {
      const center = x + 0.26 * (j ? 1 : -1);
      const y = 1.446;
      mesh.box(center, y, 0, 0.47, 0.35, 0.31, green, metal);
      mesh.box(center, y, -0.156, 0.42, 0.29, 0.027, trim);
      for (const edge of sides) {
        mesh.box(center + edge * 0.17, y, 0, 0.032, 0.37, 0.36, coal);
        mesh.box(center + edge * 0.08, y + 0.21, 0, 0.03, 0.064, 0.04, iron);
      }
      mesh.box(center, y + 0.24, 0, 0.19, 0.036, 0.047, steel);
      mesh.box(center, y, -0.18, 0.21, 0.067, 0.018, ivory, glow);
      mesh.box(center, y, -0.18, 0.067, 0.21, 0.018, ivory, glow);
    }
  }
  // A chilled rack with a hinged lid, beside the inspection tray.
  mesh.box(0.479, 1.127, 0.024, 0.276, 0.1, 0.384, green, metal);
  mesh.box(0.479, 1.188, 0.024, 0.239, 0.02, 0.342, ivory);
  for (let j = 0; j < 3; j++) {
    const z = -0.074 + j * 0.102;
    mesh.tube([0.484, 1.192, z], [0.484, 1.252, z], 0.048, trim, metal, 6);
    mesh.tube([0.484, 1.245, z], [0.484, 1.275, z], 0.041, ivory, metal, 6);
  }
  // Two trays of sealed injector tubes, clear of the seller's sight line.
  mesh.box(-0.45, 1.115, -0.07, 0.56, 0.09, 0.32, iron);
  for (let i = 0; i < 5; i++) {
    const x = -0.665 + i * 0.106;
    mesh.tube([x, 1.16, -0.13], [x, 1.32, -0.13], 0.038, green, metal, 6);
    mesh.tube([x, 1.28, -0.13], [x, 1.32, -0.13], 0.041, mint, glow, 6);
  }
}

// Sealed long cases, each with two straps crossing the lid and a pair of
// powered latches. Keep the grip between the latches accessible.
function bondedCase(mesh: DistrictMesh, x: number, y: number, width: number, rim: string) {
  const [, blue, trim, light] = finish.armory;
  casework(mesh, x, y, width, rim);
  for (const side of sides) {
    const latch = x + side * width * 0.31;
    mesh.box(latch, y + 0.198, 0, 0.068, 0.012, 0.604, iron, metal);
    mesh.box(latch, y + 0.124, -0.296, 0.068, 0.156, 0.041, iron, metal);
    mesh.box(latch, y + 0.109, -0.319, 0.123, 0.107, 0.031, blue, metal);
    mesh.box(latch, y + 0.137, -0.337, 0.083, 0.019, 0.01, light, glow);
    mesh.box(latch, y + 0.082, -0.337, 0.042, 0.036, 0.01, trim, metal);
  }
}

function contraband(mesh: DistrictMesh) {
  const [, red, trim, light] = finish.black;
  for (const [i, x] of [-1.42, 1.27].entries()) {
    casework(mesh, x, 1.07, 0.97, trim);
    if (!i) {
      casework(mesh, x - 0.04, 1.276, 0.79, red);
      for (let j = -2; j <= 2; j++)
        mesh.beam([x + j * 0.111 - 0.04, 1.35, -0.306], [x + j * 0.111 + 0.02, 1.43, -0.306], 0.033, light);
    } else {
      // Shipping tray of inert, capped fragmentation rounds.
      for (const col of [-1, 0, 1]) {
        const center = x + col * 0.266;
        mesh.tube([center, 1.265, 0], [center, 1.5, 0], 0.099, '#5f6050', metal, 8);
        for (const y of [1.3, 1.39, 1.47])
          mesh.tube([center, y, 0], [center, y + 0.021, 0], 0.105, y === 1.47 ? trim : coal, metal, 8);
        mesh.box(center, 1.53, 0, 0.094, 0.067, 0.12, iron);
        mesh.box(center + 0.037, 1.57, 0, 0.18, 0.026, 0.052, steel);
        mesh.beam([center + 0.113, 1.57, 0], [center + 0.124, 1.38, 0], 0.023, steel);
      }
    }
  }
  // A red seal, hinge and recessed keypad at the transfer hatch.
  mesh.box(0.586, 1.126, 0, 0.305, 0.11, 0.324, coal, metal);
  mesh.box(0.586, 1.189, 0.1, 0.24, 0.024, 0.081, red);
  mesh.box(0.51, 1.204, 0.1, 0.058, 0.01, 0.042, light, glow);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 2; i++) {
      mesh.box(0.508 + j * 0.078, 1.184, -0.107 + i * 0.079, 0.058, 0.022, 0.047, steel);
    }
  mesh.box(-1.94, 1.556, 0.783, 0.116, 1.42, 1.89, iron, metal);
  for (let i = 0; i < 7; i++) mesh.box(-1.86, 1.626, 0.028 + i * 0.252, 0.09, 1.21, 0.137, red, metal);
  // An offset mesh shutter hangs over the bonded locker.
  for (let j = 0; j < 6; j++) {
    mesh.box(1.54, 1.65 + j * 0.103, 1.52, 0.95, 0.051, 0.062, iron, metal);
  }
  for (const x of [1.14, 1.94]) mesh.box(x, 1.94, 1.5, 0.034, 0.76, 0.07, steel);
}

function armory(mesh: DistrictMesh) {
  const [, blue, trim, copper] = finish.armory;
  bondedCase(mesh, -1.24, 1.068, 1.28, trim);
  bondedCase(mesh, -1.32, 1.275, 1.06, blue);
  // A micrometer tray under one lamp, opposite the armorer's vise.
  mesh.box(-0.183, 1.083, -0.026, 1.61, 0.029, 0.731, '#263540', metal);
  for (let i = 0; i < 14; i++) {
    mesh.box(-0.794 + i * 0.093, 1.101, -0.34, 0.017, 0.009, i % 4 === 0 ? 0.087 : 0.048, steel);
  }
  mesh.box(0.599, 1.114, 0.066, 0.404, 0.045, 0.37, iron, metal);
  mesh.box(0.603, 1.152, 0.066, 0.059, 0.038, 0.307, steel);
  for (const z of [-0.058, 0.155]) mesh.box(0.529, 1.153, z, 0.208, 0.042, 0.053, brass, metal);
  // The armorer's vise and brass feed gauge sit beneath a suspended work lamp.
  mesh.box(1.36, 1.124, 0, 0.91, 0.11, 0.57, iron);
  mesh.tube([1.34, 1.18, 0], [1.34, 1.31, 0], 0.21, steel);
  mesh.box(1.37, 1.35, 0, 0.72, 0.15, 0.32, blue);
  for (const side of sides) {
    const x = 1.36 + side * 0.182;
    mesh.box(x, 1.47, 0, 0.145, 0.19, 0.3, trim);
    mesh.box(x, 1.572, 0, 0.173, 0.045, 0.35, steel, metal);
  }
  mesh.tube([1.37, 1.36, 0], [1.88, 1.36, 0], 0.061, steel);
  mesh.tube([1.88, 1.23, 0], [1.88, 1.48, 0], 0.023, brass);
  for (let i = 0; i < 7; i++) mesh.box(-1.62 + i * 0.098, 1.492, 0, 0.065, 0.05, 0.214, copper);
}

function atelier(mesh: DistrictMesh) {
  const thread = ['#e1b066', '#934951', '#7b6398', '#659491', '#ded0b6'];
  // A measured length of tape rolls over the cutting edge.
  mesh.box(-0.461, 1.084, -0.16, 0.107, 0.022, 0.67, brass, 2);
  mesh.box(-0.461, 0.827, -0.49, 0.107, 0.519, 0.019, brass, 2);
  for (let j = 0; j < 9; j++)
    mesh.box(-0.482, 0.615 + j * 0.053, -0.502, j % 3 === 0 ? 0.059 : 0.031, 0.012, 0.008, coal);
  mesh.box(-0.461, 0.564, -0.49, 0.111, 0.043, 0.026, iron, metal);
  mesh.tube([0.402, 1.074, -0.139], [0.402, 1.138, -0.139], 0.102, brass, metal);
  mesh.tube([0.402, 1.138, -0.139], [0.402, 1.154, -0.139], 0.075, thread[1]!, 2);
  // Heavy textile bolts, stitched hems, a spool rail and a task lamp.
  for (let j = 0; j < 5; j++) {
    const y = 1.122 + j * 0.11;
    const x = -1.098 + Math.sin(j * 3.88) * 0.042;
    mesh.box(x, y, 0, 1.08, 0.104, 0.48, thread[j]!, 2);
    mesh.box(x + 0.31, y, -0.246, 0.037, 0.102, 0.026, ivory);
    for (const side of sides) mesh.box(x + side * 0.49, y, -0.245, 0.012, 0.1, 0.022, iron);
  }
  mesh.box(1.123, 1.13, 0, 1.096, 0.124, 0.39, iron, metal);
  for (let j = 0; j < 5; j++) {
    const x = 0.735 + j * 0.194;
    const top = 1.48 + (j % 2) * 0.11;
    mesh.tube([x, 1.21, 0], [x, top, 0], 0.091, thread[4 - j]!, 2);
    for (const y of [1.19, top]) mesh.tube([x, y, 0], [x, y + 0.029, 0], 0.094, brass, metal);
    mesh.tube([x, top, 0], [x, top + 0.08, 0], 0.026, steel, metal, 6);
  }
}
const displays = { armory, convenience: firstAid, tailor: atelier, black: contraband };

export function furnishCounter(mesh: DistrictMesh, id: MarketId) {
  const [base, mid, trim, accent] = finish[id];
  const surface = { black: '#452e30', convenience: '#bdd7c4', armory: '#465467', tailor: '#774044' }[id];
  mesh.box(0, 1.065, -0.015, 3.874, 0.026, 0.921, surface, id === 'tailor' ? 2 : metal);
  mesh.box(0, 1.024, -0.478, 3.85, 0.092, 0.019, surface, metal);
  mesh.box(0, 0.975, -0.495, 3.788, 0.025, 0.024, trim, metal);
  displays[id](mesh);
  // Keep the counter centre clear for the clerk, with both wings lit separately.
  for (const side of sides) {
    const x = side * 1.84;
    if (id === 'armory') {
      mesh.box(x, 2.15, 0.55, 0.1, 1.65, 0.14, mid, metal);
      mesh.beam([x, 2.02, 0.55], [x, 2.31, -0.05], 0.05, steel);
      mesh.box(x, 2.32, 0.04, 0.22, 0.08, 0.7, base, metal);
      mesh.box(x, 2.27, 0.06, 0.12, 0.028, 0.54, accent, glow);
    }
    mesh.box(x, 0.61, -0.46, 0.07, 0.68, 0.038, trim, metal);
    mesh.box(x, 0.89, -0.48, 0.06, 0.085, 0.027, accent, glow);
  }
  // At the shared pickup point, a receipt on a low enamel weigh plate.
  mesh.box(0, 1.089, -0.105, 0.56, 0.036, 0.39, iron, metal);
  mesh.box(0, 1.112, -0.13, 0.405, 0.01, 0.266, base);
  mesh.box(0.14, 1.121, -0.13, 0.063, 0.012, 0.2, accent, glow);
  for (let j = 0; j < 3; j++) mesh.box(-0.061, 1.122, -0.2 + 0.068 * j, 0.19, 0.012, 0.014, trim, glow);
}
