import type { DistrictMesh } from './districtMesh.ts';
import type { City } from './raumData.ts';

import { sides, brass, warm, pine, garden, wheat, mint, enclosure } from './terraceFrame.ts';

// The glasshouses and the cards planted on their shelves share each position.
// Leave the last twelve metres to the original Collective building and its cisterns.
const houses = sides.flatMap((side) =>
  Array.from({ length: 3 }, (_unused, i) => {
    const deep = (i + (side > 0 ? 1 : 0)) % 2 === 0;
    return { side, i, z: 13.63 + i * 8.8, edge: deep ? 7.8 : 9.1, h: deep ? 11.6 : 8.3, beds: deep ? 3 : 2 };
  }),
);
const flyovers = [
  { z: 16, h: 6.8 },
  { z: 31.8, h: 10.1 },
];
const rowHeight = 3.38;
const orchardBed = { x: 5.13, z: 33.34, soil: 0.87 };
const vineBox = { yaw: 0.24, z: -0.96, depth: 0.65 };
export function terracePlants(city: City, mesh: DistrictMesh) {
  for (const { side, z, edge, beds } of houses)
    for (let bed = 0; bed < beds; bed++)
      for (let sprig = 0; sprig < 9; sprig++) {
        const phase = z + bed * 4.09 + side * sprig * 2.73;
        const pos = mesh.world(
          side * (edge - 0.84 + 0.096 * Math.cos(phase)),
          0.9 + bed * rowHeight,
          z + (sprig - 4) * 0.86 + 0.085 * Math.sin(phase),
        );
        city.flora.push([
          ...pos,
          1.12 + 0.13 * Math.cos(phase),
          1.02 + 0.28 * Math.sin(phase),
          ((sprig + bed) % 3 ? 'fern.' : 'mallow.') + ((sprig + bed) % 4),
        ]);
      }
  // Pin each pair to the actual front of its angled box. The second bridge has its own drape.
  const cosine = Math.cos(vineBox.yaw),
    sine = Math.sin(vineBox.yaw);
  for (const { z, h } of flyovers)
    for (let i = 0; i < 25; i++) {
      const tall = 1.57 + 0.56 * Math.sin(i * 1.13 + z);
      // The two catches sit a little apart in depth so the loose ends may cross in a gust.
      const along = i % 2 ? 0.26 : -0.26;
      const lip = vineBox.depth * 0.5 + (i % 2 ? 0.013 : 0.005);
      const x = Math.floor(i / 2) - 6 + along * cosine - lip * sine;
      const front = z + vineBox.z - along * sine - lip * cosine;
      const width = 0.517 + 0.043 * Math.cos(i * 1.7 + z);
      city.flora.push([...mesh.world(x, h - tall + 0.48, front), width, tall, 'trailing.' + (i % 4), vineBox.yaw]);
    }
  // Leave the seating ring clear and grow small clumps in the soil around the modelled trunk.
  const { x, z, soil } = orchardBed;
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.15 * Math.sin(i * 2.4)) * Math.PI) / 5;
    const radius = 0.63 + 0.07 * Math.cos(i * 1.9);
    const pos = mesh.world(x + radius * Math.cos(a), soil - 0.01, z + radius * Math.sin(a));
    city.flora.push([...pos, 0.46, 0.32 + 0.085 * Math.sin(i * 1.81), (i % 3 ? 'fern.' : 'mallow.') + (i % 4)]);
  }
}

// A spine of water under overlapping crowns keeps the crop rows readable from both levels.
function crops(mesh: DistrictMesh, x: number, y: number, z: number, length: number, seed: number) {
  mesh.box(x, y, z, 1.08, 0.52, length, wheat);
  mesh.box(x, y + 0.27, z, 1, 0.05, length - 0.08, '#60b5ad', 11);
  mesh.box(x, y - 0.18, z, 1.12, 0.08, length + 0.02, brass, 6);
  // The upper rows are seen under the Court's own fern cards. Keep the wider clumps
  // behind them sparse enough for the silhouette of the leaves to show through.
  const count = Math.floor(length / (y > 3 ? 1.45 : 0.98));
  for (let i = 0; i < count; i++) {
    const phase = i + seed;
    const rowZ = z + ((i + 0.5) / count - 0.5) * length;
    const h = 0.54 + 0.19 * Math.sin(phase * 4.7);
    mesh.box(x, y + 0.31 + h * 0.28, rowZ, 0.88, h * 0.66, 0.96, garden, 0, phase * 0.72);
    if (y > 3 && phase % 2) continue;
    mesh.beam(
      [x, y + 0.31, rowZ],
      [x + 0.44 * Math.sin(phase * 2.3), y + 0.31 + h, rowZ + 0.24],
      0.4,
      phase % 3 ? '#79aa47' : '#abbe56',
      0,
    );
    if (phase % 4 === 0 && y < 3)
      mesh.box(x - Math.sign(x) * 0.45, y + 0.72, rowZ - 0.16, 0.23, 0.23, 0.23, '#f79d4d', 0, 0.74);
  }
}

// A raised flume pours over a paddle wheel. Keep a second path round the outside,
// between the brickwork and the windows of the recessed terrace.
function mill(mesh: DistrictMesh) {
  const x = -5.26,
    z = 23.4;
  const water = '#48bcb9',
    foam = '#b5f8e8',
    copper = '#a15f34';
  const run = 6.84;
  mesh.block(x, z, 2.08, run + 0.06);
  mesh.box(x, 0.25, z, 2.01, 0.5, run, pine);
  mesh.box(x, 0.516, z, 1.86, 0.06, run - 0.14, water, 11);
  for (const side of sides) {
    mesh.box(x + side * 0.94, 0.53, z, 0.15, 0.29, run + 0.01, wheat);
    mesh.box(x + side * 0.95, 0.28, z, 0.16, 0.07, run - 0.04, brass, 6);
    mesh.box(x, 0.53, z + side * (run / 2 - 0.06), 1.73, 0.29, 0.15, wheat);
    for (let i = 0; i < 4; i++) {
      mesh.box(
        x + 0.42 * Math.sin(2.8 * i),
        0.56,
        z + side * (2.32 + i * 0.26),
        0.71 + 0.22 * Math.cos(2 * i),
        0.02,
        0.061,
        foam,
        11,
        side * 0.1,
      );
    }
    const post = x + 0.82 * side;
    for (const a of sides) {
      const foot = z + 1.25 * a;
      mesh.box(post, 0.72, foot, 0.35, 0.21, 0.53, pine);
      mesh.beam([post, 0.78, foot], [post, 2.62, z], 0.21, copper);
      mesh.box(post + 0.17 * side, 0.72, foot, 0.04, 0.12, 0.31, brass, 6);
    }
    const rim = x + 0.53 * side;
    const point = (i: number): [number, number, number] => [
      rim,
      2.46 + 1.98 * Math.cos((i * Math.PI) / 8),
      z + 1.98 * Math.sin((i * Math.PI) / 8),
    ];
    for (let i = 0; i < 16; i++) {
      mesh.beam(point(i), point(i + 1), 0.19, brass);
      if (i % 2 === 0) mesh.beam([rim, 2.46, z], point(i), 0.14, copper);
      if (side > 0) {
        const [, y, row] = point(i);
        mesh.beam([x - 0.56, y, row], [x + 0.56, y, row], 0.32, i % 2 === 0 ? garden : pine);
      }
    }
  }
  mesh.tube([x - 1, 2.46, z], [x + 1, 2.46, z], 0.32, brass, 6, 10);
  mesh.tube([x + 0.97, 2.46, z], [x + 1.04, 2.46, z], 0.22, pine, 6, 8);
  mesh.tube([x + 1.04, 2.46, z], [x + 1.06, 2.46, z], 0.108, mint, 11, 8);
  mesh.box(-7.02, 5.09, z + 1.34, 4.15, 0.2, 1.32, pine);
  for (const side of sides) {
    mesh.box(-7.02, 5.29, z + 1.34 + 0.6 * side, 4.22, 0.26, 0.16, brass, 6);
    mesh.beam([-8.74, 3.18, z + 1.34 + 0.54 * side], [-5.64, 5.03, z + 1.34 + 0.54 * side], 0.18, copper);
  }
  mesh.box(-6.98, 5.24, z + 1.34, 4.05, 0.12, 1.04, water, 11);
  // Offset the white edges from the deeper turquoise sheets so they do not share faces.
  for (let i = -2; i <= 2; i++) {
    const origin = z + 1.34 + i * 0.2;
    const color = i % 2 ? foam : water;
    const lip = -4.89 + 0.044 * Math.cos(i * 3);
    mesh.beam([lip - 0.12, 5.24, origin], [lip + 0.13, 5.09, origin], 0.19, color, 11);
    mesh.beam([lip + 0.13, 5.09, origin], [lip + 0.18, 3.52, origin + 0.17], 0.18, color, 11);
    mesh.beam([lip + 0.18, 3.52, origin + 0.17], [lip + 0.29, 0.58, origin + 0.86], 0.13, color, 11);
    mesh.box(lip + 0.26, 0.62, origin + 0.9, 0.18, 0.23, 0.27, foam, 11, 0.47 * i);
    mesh.beam(
      [lip + 0.17, 0.57, origin + 0.92],
      [lip + 0.12, 0.83 + 0.08 * Math.cos(i * 4), origin + 1.07],
      0.064,
      foam,
      11,
    );
  }
  mesh.lamp(-3.98, 2.35, z, 5, water, 0.65);
}

function marketTray(mesh: DistrictMesh, x: number, z: number, fruit: boolean) {
  mesh.box(x, 0.72, z, 1.16, 0.61, 4.4, '#985534');
  mesh.box(x, 0.99, z, 1.06, 0.11, 4.32, pine);
  for (const side of sides) {
    mesh.box(x + side * 0.58, 0.63, z, 0.05, 0.08, 4.38, wheat);
    for (let i = -1; i <= 1; i++) mesh.box(x + side * 0.59, 0.71, z + 2.09 * i, 0.06, 0.55, 0.11, brass, 6);
  }
  for (const side of sides) mesh.box(x + side * 0.54, 1.06, z, 0.12, 0.18, 4.41, wheat);
  for (let i = -2; i <= 2; i++) mesh.box(x, 1.09, z + i * 1.07, 1.01, 0.17, 0.08, wheat);
  for (let row = 0; row < 4; row++) {
    const seedZ = z + (row - 1.5) * 1.07;
    const tint = ['#e4593e', '#f5b644', '#96bf4d', '#cc5146'][row]!;
    if (fruit) {
      // Broad gourds, small fruit, and topmost stalks in four separate bins.
      for (const a of sides)
        for (const b of sides) {
          const fruitX = x + 0.22 * a,
            fruitZ = seedZ + 0.23 * b;
          const h = row % 2 ? 0.32 : 0.44;
          mesh.tube([fruitX, 1.04, fruitZ], [fruitX, 1.04 + h, fruitZ], 0.215, tint, 0, 6);
          mesh.box(fruitX, 1.07 + h, fruitZ, 0.08, 0.08, 0.12, garden, 0, a * 0.53);
        }
      mesh.box(x, 1.38, seedZ, 0.32, 0.28, 0.38, row % 2 ? '#f9983b' : '#ee6941', 0, 0.34);
    } else {
      for (const a of sides) {
        const cup = x + 0.23 * a;
        mesh.tube([cup, 1.05, seedZ], [cup, 1.48, seedZ], 0.225, '#25463d', 6, 6);
        mesh.tube([cup, 1.34, seedZ], [cup, 1.41, seedZ], 0.235, tint, 11, 6);
        mesh.tube([cup, 1.48, seedZ], [cup, 1.57, seedZ], 0.245, brass, 6, 6);
      }
    }
  }
}

// This ring of low seating doubles as the outer lip of an orchard planter.
function orchard(mesh: DistrictMesh) {
  const { x, z, soil } = orchardBed;
  mesh.block(x, z, 3.15, 3.15);
  mesh.tube([x, 0, z], [x, 0.41, z], 1.41, pine, 1, 12);
  mesh.tube([x, 0.41, z], [x, 0.56, z], 1.57, wheat, 6, 12);
  mesh.tube([x, 0.56, z], [x, 0.83, z], 1.04, brass, 6, 12);
  mesh.tube([x, 0.83, z], [x, soil, z], 0.99, '#694633', 0, 12);
  mesh.tube([x, soil, z], [x - 0.18, 3.82, z], 0.27, '#815839', 1, 7);
  // Buttress roots emerge at the same trunk and disappear into soil between the low ferns.
  for (let i = 0; i < 5; i++) {
    const angle = (i + 0.25) * Math.PI * 0.4;
    const reach = 0.55 + 0.14 * Math.cos(i * 2.83);
    mesh.beam(
      [x, soil + 0.22, z],
      [x + reach * Math.cos(angle), soil - 0.07, z + reach * Math.sin(angle)],
      0.14,
      '#63432f',
      1,
    );
  }
  for (let i = 0; i < 7; i++) {
    const angle = (i * 2 * Math.PI) / 7;
    const endX = x + 1.21 * Math.cos(angle),
      endZ = z + 1.21 * Math.sin(angle);
    const y = 3.1 + 0.62 * Math.sin(angle * 2);
    mesh.beam([x - 0.07, 1.72, z], [endX, y, endZ], 0.22, '#855830');
    // Tilted, stepped crowns keep the underside shaded and the fruit visible from below.
    mesh.tube(
      [endX, y - 0.26, endZ],
      [endX + 0.13 * Math.sin(angle), y + 0.63, endZ + 0.1],
      0.98,
      i % 2 ? '#277344' : '#418733',
      0,
      7,
    );
    mesh.tube(
      [endX, y + 0.44, endZ],
      [endX - 0.15 * Math.cos(angle), y + 1.08, endZ - 0.15],
      0.84,
      i % 3 ? '#69a442' : '#86b449',
      0,
      6,
    );
    mesh.box(endX - 0.17, y + 1.13, endZ - 0.16, 0.86, 0.38, 0.91, '#94bf57', 0, angle + 0.35);
    for (const a of sides) mesh.box(endX + 0.39 * a, y - 0.36, endZ + 0.26 * a, 0.31, 0.38, 0.34, '#ff9e33', 0, angle);
    mesh.beam([x, 0.91, z], [x + 0.73 * Math.cos(angle), 1.36, z + 0.73 * Math.sin(angle)], 0.3, garden, 0);
  }
  mesh.tube([x, 3.96, z], [x - 0.12, 5.12, z + 0.11], 1.03, '#72a949', 0, 7);
  mesh.tube([x - 0.1, 5, z], [x - 0.18, 5.44, z - 0.14], 0.75, '#87b84a', 0, 6);
}
export function saturnian(mesh: DistrictMesh) {
  enclosure(mesh, pine, garden, 11);
  // Stagger the height and depth of the houses so the street widens around the co-op stalls.
  for (const { side, i, z, edge, h, beds } of houses) {
    const x = side * edge;
    mesh.box((side * (11 + edge)) / 2, h / 2, z, 11 - edge, h, 8.76, beds === 3 ? wheat : '#ae855b');
    mesh.block((side * (11 + edge - 0.97)) / 2, z, 11 - edge + 0.97, 8.8);
    mesh.box(x, h, z, 1.94, 0.29, 8.79, garden);
    mesh.box(x, 1.06, z, 0.3, 2.1, 8.54, '#70513d');
    for (const a of sides) {
      mesh.box(x - side * 0.22, h * 0.5, z + 4.12 * a, 0.54, h + 0.11, 0.44, brass, 6);
      mesh.beam([x, h - 1.48, z + a * 4.12], [x - 1.3 * side, h, z + a * 4.12], 0.21, pine);
    }
    for (let j = 0; j < beds; j++) {
      const y = 0.63 + j * rowHeight;
      mesh.box(x, y + 1.35, z, 0.11, 1.9, 8.32, pine);
      for (const a of [-3, 0, 3]) {
        const lit = (a + i + j) % 4 === 0;
        mesh.box(x - side * 0.13, y + 1.61, z + a, 0.14, 0.97, 2.44, lit ? warm : '#4b8a7a', lit ? 11 : 0);
      }
      const bed = x - side * 0.44;
      crops(mesh, bed, y, z, 7.84, i + j * 7);
      mesh.box(bed, y + 2.61, z, 1.65, 0.15, 8.51, garden);
      mesh.box(bed - side * 0.47, y + 2.51, z, 0.21, 0.08, 7.91, mint, 43);
    }
    // Double-walled seed vault in the upper bay. Each capsule has a
    // restrained seedling and an independent inspection light.
    const inner = x - side * 0.53;
    for (let n = -2; n <= 2; n++) {
      const row = z + n * 1.41;
      const y = beds * rowHeight + 0.12;
      mesh.tube([inner, y, row], [inner, y + 0.93, row], 0.31, pine, 6);
      for (const end of [y, y + 0.88]) mesh.tube([inner, end, row], [inner, end + 0.076, row], 0.39, brass, 6);
      mesh.box(inner - side * 0.31, y + 0.52, row, 0.074, 0.64, 0.33, mint, 43);
      mesh.beam([inner - side * 0.36, y + 0.19, row], [inner - side * 0.36, y + 0.65, row + 0.059], 0.069, garden);
      mesh.beam([inner - side * 0.36, y + 0.53, row], [inner - side * 0.36, y + 0.71, row - 0.125], 0.077, pine);
    }
    mesh.tube([x - side * 0.46, 0, z - 3.93], [x - side * 0.46, h + 0.68, z - 3.93], 0.17, brass, 6, 6);
  }
  for (const side of sides) {
    // Harvest crates flank the market.
    const stackX = side * 5.93;
    const stackZ = side > 0 ? 14.65 : 34;
    mesh.block(stackX, stackZ, 1.19, 2.36);
    for (let i = 0; i < 3; i++) {
      const y = i === 2 ? 0.88 : 0.3;
      const z = stackZ + (i === 1 ? 0.59 : -0.59);
      mesh.box(stackX, y, z, 1.08, 0.57, 1.11, '#93603e');
      for (const a of sides) {
        mesh.box(stackX, y + a * 0.22, z, 1.16, 0.1, 1.14, wheat);
        mesh.box(stackX + 0.46 * a, y, z, 0.12, 0.58, 1.16, brass, 6);
      }
      mesh.box(stackX, y, z - 0.57, 0.4, 0.14, 0.06, pine);
    }
  }
  mill(mesh);
  orchard(mesh);
  // Irrigation flyovers. Suspended vines hang below the handrail, clear of the path.
  for (const { z, h } of flyovers) {
    mesh.box(0, h, z, 18.4, 0.39, 1.88, pine);
    for (const a of sides) {
      mesh.tube([-9, h - 0.31, z + a * 0.67], [9, h - 0.31, z + a * 0.67], 0.16, brass, 6, 8);
      mesh.box(0, h + 1.38, z + a * 0.84, 18, 0.13, 0.14, wheat);
      for (let x = -8; x <= 8; x += 2) mesh.box(x, h + 0.75, z + a * 0.84, 0.1, 1.25, 0.1, wheat);
    }
    mesh.box(0, h - 0.65, z, 6, 0.07, 0.21, warm, 11);
    for (let i = 0; i < 13; i++) {
      const x = i - 6,
        y = h - (Math.abs(x) < 2 ? 0.78 : 1.41 + 0.87 * Math.cos(i * 1.37 + z));
      mesh.box(x, h + 0.39, z + vineBox.z, 1.1, 0.61, vineBox.depth, garden, 0, vineBox.yaw);
      mesh.beam([x, h + 0.45, z - 1.09], [x + 0.26, y, z - 1.18], 0.22, '#3c944a', 0);
      mesh.beam([x + 0.26, y, z - 1.18], [x + 0.52, y + 0.55, z - 1.32], 0.27, '#95bd59', 0);
    }
    mesh.lamp(0, h - 1.15, z, h + 1.2, warm);
  }
  // Open market on alternating sides. Leave space to pass behind each stall.
  for (const side of sides) {
    const z = side === 1 ? 20 : 30;
    const x = side * 3.59;
    marketTray(mesh, x, z, side > 0);
    mesh.box(x, 0.23, z, 1, 0.45, 4.3, pine);
    mesh.block(x, z, 1.34, 4.65);
    for (const a of sides) {
      mesh.box(x, 1.63, z + 2.21 * a, 0.15, 3.26, 0.15, brass, 6);
      mesh.beam([x, 2.56, z + 2.21 * a], [x + side, 3.24, z + 2.21 * a], 0.13, brass);
    }
    for (let i = -3; i <= 3; i++) {
      const tint = i % 2 ? wheat : garden;
      mesh.beam([x - 1.05 * side, 3.04, z + i * 0.69], [x + 1.05 * side, 3.46, z + i * 0.69], 0.68, tint);
      mesh.box(x - side, 2.72, z + i * 0.69, 0.1, 0.4, 0.65, tint);
    }
    // A hanging board marks the market without adding an interaction prompt.
    mesh.box(x, 2.77, z - 2.45, 2.06, 0.6, 0.12, pine);
    mesh.sign(x, 2.77, z - 2.53, 1.86, 0.38, side === 1 ? 'PRODUCE' : 'SEED BANK', warm);
    mesh.box(x, 2.76, z, 0.18, 0.09, 3.88, warm, 11);
    mesh.lamp(x, 2.42, z, 5, warm);
  }
  cisterns(mesh);
  fountain(mesh);
  seal(mesh);
}

// The original fountain faces the wheel across the lane, beside the greenhouse beds.
function fountain(mesh: DistrictMesh) {
  const center = 4.99;
  const row = 26;
  mesh.block(center, row, 4, 4);
  mesh.tube([center, 0, row], [center, 0.74, row], 1.98, brass, 6, 12);
  mesh.tube([center, 0.74, row], [center, 0.79, row], 1.8, '#81e0db', 11, 12);
  mesh.tube([center, 0.79, row], [center, 3.24, row], 0.33, '#91e9e1', 11, 8);
  mesh.tube([center, 3.24, row], [center, 3.5, row], 1.26, wheat, 1, 10);
  mesh.tube([center, 3.5, row], [center, 3.55, row], 1.08, mint, 11, 10);
  for (let i = 0; i < 10; i++) {
    const x = center + 1.05 * Math.sin((i * Math.PI) / 5),
      z = row + 1.05 * Math.cos((i * Math.PI) / 5);
    mesh.tube([x, 0.79, z], [x, 3.24, z], 0.04, '#53b3b2', 11, 4);
    mesh.box(x, 0.8, z, 0.29, 0.056, 0.11, '#b5f8e8', 11, i * 0.7);
  }
  mesh.lamp(center, 2.8, row - 2.47, 5, mint);
}

// Two elevated tanks feed the bridge, leaving the middle clear all the way to the envoy.
function cisterns(mesh: DistrictMesh) {
  for (const side of sides) {
    const x = side * 9.69;
    const z = 37.31;
    mesh.box(x, 5.5, 43.26, 2.68, 11, 9.5, garden);
    mesh.block(x, 41.95, 2.68, 12.1);
    mesh.tube([x, 0, z], [x, 13.4, z], 1.18, wheat, 1, 10);
    for (const y of [0.52, 3, 6, 9, 12, 13.4])
      mesh.tube([x, y, z], [x, y + 0.26, z], 1.33, y === 12 ? mint : brass, y === 12 ? 11 : 6, 10);
    mesh.box(x, 7.4, z - 1.18, 0.42, 8.4, 0.11, mint, 11);
    for (let i = 0; i < 8; i++) mesh.box(x - side * 0.32, 3.65 + i, z - 1.19, i % 2 ? 0.39 : 0.22, 0.086, 0.12, pine);
    const lip = 8.71 * side;
    const bridge = flyovers[1]!;
    mesh.tube([lip, bridge.h, z], [lip, bridge.h, bridge.z], 0.23, brass, 6);
    mesh.lamp(x - side * 1.19, 3.4, z - 1.39, 6, mint);
  }
}

// Mount the ring on the first aqueduct. Its open upper arc frames the sky on approach.
function seal(mesh: DistrictMesh) {
  const { z, h } = flyovers[0]!;
  const face = z - 1.32;
  const y = h + 2.61;
  mesh.box(0, h + 1.94, face + 0.31, 3.33, 4.38, 0.45, pine);
  mesh.box(0, y, face + 0.06, 3.06, 3.04, 0.14, garden);
  mesh.glyph(0, y, face - 0.03, 2.61);
  const orbit = (i: number): [number, number, number] => {
    const t = (Math.PI * i) / 12;
    return [3.58 * Math.cos(t), y + 2.13 * Math.sin(t) + 0.91 * Math.cos(t), face - 0.13];
  };
  for (let i = 0; i < 24; i++)
    mesh.beam(orbit(i), orbit(i + 1), 0.16, i % 4 === 0 ? mint : brass, i % 4 === 0 ? 11 : 6);
}
