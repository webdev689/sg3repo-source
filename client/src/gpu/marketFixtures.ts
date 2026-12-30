// Stock on the two long walls of the High Market. Products on display are props.
// The counter still owns the day's offers and fitted cosmetics.
import type { ShopDesign } from './marketPlan.ts';
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { shopWidth } from './marketPlan.ts';
import { finish } from './marketSigns.ts';
import type { V } from './raumPath.ts';

const ivory = '#f0e9cd';
const copper = '#e09369';
const violet = '#be92ff';
const glass = '#7eddd5';

// Face each bay from the aisle. X runs across the shelves, Y is measured
// from the floor and depth runs from the wall toward the viewer.
function bay(mesh: DistrictMesh, id: ShopDesign, side: number, halfWidth: number) {
  const [base, mid, trim, light] = finish[id];
  const point = (x: number, y: number, depth: number): V => [side * (halfWidth - depth), y, -2.35 + side * x];
  function box(x: number, y: number, depth: number, w: number, h: number, thick: number, color: string, mat = metal) {
    mesh.box(...point(x, y, depth), thick, h, w, color, mat);
  }
  function beam(a: V, b: V, width: number, color: string, mat = metal) {
    mesh.beam(point(...a), point(...b), width, color, mat);
  }
  function tube(a: V, b: V, radius: number, color: string, facets = 8, mat = metal) {
    mesh.tube(point(...a), point(...b), radius, color, mat, facets);
  }
  // Printed bands, vents and enamel inlays only need the aisle-facing triangles.
  function mark(x: number, y: number, depth: number, w: number, h: number, color: string, mat = 1, lean = 0) {
    const corner = (a: number, b: number) => point(x + (w * a + lean * b) / 2, y + (h * b) / 2, depth);
    mesh.sheet(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), color, mat);
  }
  function shelf(top: number, width = 2.58) {
    const center = width / 2 - 1.29;
    box(center, top - 0.04, 0.31, width, 0.08, 0.49, iron);
    mark(center, top - 0.023, 0.557, width - 0.02, 0.028, trim, metal);
    for (const col of [-1, 0, 1]) mark(center + col * width * 0.41, top - 0.049, 0.559, 0.16, 0.026, ivory);
  }

  // Recessed toe kick, drawer pulls, folded uprights and a luminous pelmet.
  box(0, 1.42, 0.045, 2.68, 2.6, 0.07, base);
  box(0, 0.31, 0.23, 2.7, 0.34, 0.42, coal);
  for (const edge of sides) {
    box(edge * 1.33, 1.47, 0.18, 0.08, 2.15, 0.36, mid);
    mark(edge * 1.33, 1.53, 0.362, 0.027, 2.0, trim, metal);
    box(edge * 0.647, 0.325, 0.458, 1.27, 0.29, 0.08, mid);
    box(edge * 0.647, 0.395, 0.522, 0.33, 0.047, 0.055, steel);
    for (let i = 0; i < 5; i++) mark(edge * (0.985 + i * 0.044), 0.312, 0.501, 0.021, 0.138, base, 1, 0.042);
  }
  shelf(0.55);
  box(0, 2.63, 0.274, 2.74, 0.17, 0.548, mid);
  mark(0, 2.674, 0.55, 2.69, 0.016, trim);
  box(0, 2.547, 0.49, 2.42, 0.033, 0.077, light, glow);
  return { box, beam, tube, mark, shelf };
}

type Bay = ReturnType<typeof bay>;

function supplies({ box, beam, tube, mark, shelf }: Bay) {
  const [base, green, trim, mint] = finish.convenience;
  shelf(1.2);
  shelf(1.88);
  // Trauma bags in canvas sleeves, with a carrying handle and two web straps.
  for (const x of [-0.93, -0.31, 0.31, 0.93]) {
    box(x, 0.744, 0.286, 0.559, 0.388, 0.348, green, 2);
    box(x, 1.029, 0.286, 0.292, 0.042, 0.061, steel);
    for (const edge of sides) box(x + edge * 0.12, 0.978, 0.286, 0.038, 0.089, 0.05, iron);
    box(x, 0.745, 0.468, 0.395, 0.273, 0.05, trim, 2);
    for (const edge of sides) mark(x + edge * 0.236, 0.744, 0.463, 0.038, 0.376, base);
    mark(x, 0.74, 0.496, 0.2, 0.064, ivory);
    mark(x, 0.74, 0.499, 0.064, 0.2, ivory);
  }
  // Two trays of capped throwables beside a caddy of emergency injectors.
  for (let i = 0; i < 6; i++) {
    const x = -1.12 + i * 0.28;
    const tint = i < 3 ? '#5f6050' : '#75c8cf';
    const top = i < 3 ? 1.52 : 1.62;
    tube([x, 1.2, 0.32], [x, top, 0.32], 0.113, tint);
    tube([x, top - 0.104, 0.32], [x, top - 0.06, 0.32], 0.116, i < 3 ? brass : green);
    box(x, top + 0.024, 0.32, 0.116, 0.071, 0.1, iron);
    box(x + 0.041, top + 0.07, 0.32, 0.179, 0.025, 0.066, steel);
    beam([x + 0.12, top + 0.07, 0.32], [x + 0.13, top - 0.09, 0.32], 0.022, steel);
  }
  for (const x of [-0.84, 0]) box(x, 1.242, 0.46, 0.811, 0.084, 0.057, trim);
  box(0.934, 1.325, 0.286, 0.594, 0.25, 0.369, green);
  mark(0.934, 1.337, 0.473, 0.38, 0.081, mint);
  for (let i = 0; i < 4; i++) {
    const x = 0.727 + i * 0.138;
    box(x, 1.55, 0.32, 0.095, 0.23, 0.106, ivory);
    for (let j = 0; j < 3; j++) mark(x - 0.015, 1.479 + j * 0.035, 0.376, j === 1 ? 0.025 : 0.044, 0.011, green);
    box(x, 1.688, 0.32, 0.074, 0.058, 0.08, i % 2 ? copper : mint);
  }
  // Folded shelter kits. Color-coded end seals and foil manifest tabs.
  for (const x of [-0.94, -0.31, 0.32, 0.95]) {
    box(x, 2.112, 0.29, 0.54, 0.464, 0.32, x > 0 ? '#e4ad64' : '#54847b', 2);
    box(x, 2.22, 0.459, 0.557, 0.135, 0.062, green, 2);
    for (const edge of sides) {
      mark(x + edge * 0.19, 2.017, 0.453, 0.05, 0.263, base);
      mark(x + edge * 0.19, 2.2, 0.493, 0.062, 0.085, steel, metal);
    }
    mark(x, 2.02, 0.453, 0.187, 0.093, ivory);
    mark(x, 2.037, 0.456, 0.136, 0.023, base);
  }
}

function fittings({ box, beam, mark, shelf }: Bay) {
  const colors = ['#a5535b', '#e6af69', '#71a3a9', '#558473', '#b78ca9'];
  shelf(1.015);
  box(0, 2.397, 0.25, 2.62, 0.048, 0.061, steel);
  // Padded jackets on hangers. Each has its own shoulder yoke and unit patch.
  for (const [index, x] of [-0.843, 0, 0.843].entries()) {
    const fabric = colors[index * 2]!;
    box(x, 2.29, 0.25, 0.043, 0.196, 0.045, steel);
    box(x, 1.708, 0.24, 0.55, 0.85, 0.244, fabric, 2);
    box(x, 2.13, 0.245, 0.32, 0.15, 0.25, iron, 2);
    for (const edge of sides) {
      beam([x + edge * 0.113, 2.075, 0.25], [x + edge * 0.284, 1.984, 0.25], 0.222, fabric, 2);
      beam([x + edge * 0.287, 2.018, 0.25], [x + edge * 0.33, 1.463, 0.25], 0.158, fabric, 2);
      box(x + edge * 0.328, 1.466, 0.252, 0.157, 0.087, 0.167, iron, 2);
      mark(x + edge * 0.14, 1.505, 0.365, 0.203, 0.146, iron);
      mark(x + edge * 0.14, 1.574, 0.368, 0.2, 0.021, steel);
      mark(x + edge * 0.129, 1.972, 0.367, 0.242, 0.121, ivory, 2, edge * 0.058);
    }
    mark(x, 1.704, 0.371, 0.032, 0.85, coal);
    mark(x, 1.989, 0.375, 0.043, 0.073, steel, metal);
    box(x, 1.293, 0.24, 0.548, 0.067, 0.259, iron, 2);
    for (const edge of sides) mark(x + edge * 0.168, 1.296, 0.373, 0.057, 0.064, brass, metal);
    mark(x + 0.137, 1.821, 0.366, 0.127, 0.092, coal);
    for (let i = 0; i <= index; i++) mark(x + 0.097 + i * 0.038, 1.821, 0.369, 0.025, 0.048, brass, metal);
  }
  // Stacks of dyed cloth below the rail, wrapped in a white paper band.
  for (const [index, tint] of colors.entries()) {
    const x = (index - 2) * 0.497;
    for (let i = 0; i < 3; i++) {
      box(x, 0.609 + i * 0.117, 0.296, 0.445, 0.118, 0.378, tint, 2);
      mark(x + 0.126, 0.609 + i * 0.117, 0.488, 0.069, 0.116, ivory);
    }
  }
}

function longGuns({ box, beam, tube, mark }: Bay) {
  const [, red, trim, light] = finish.black;
  for (const x of [-0.76, 0.555]) box(x, 1.537, 0.121, 0.082, 1.96, 0.082, steel);
  // Three cut-down shop models on paired cradles. Vary the stocks,
  // fore-ends, feed systems and top silhouettes at eye level.
  for (const [index, y] of [1.008, 1.596, 2.217].entries()) {
    const paint = [red, '#93968b', '#66615d'][index]!;
    const reach = [1.034, 0.934, 1.217][index]!;
    for (const x of [-0.76, 0.555]) {
      box(x, y - 0.111, 0.268, 0.088, 0.071, 0.324, iron);
      box(x, y - 0.062, 0.418, 0.077, 0.156, 0.048, trim);
      mark(x, y - 0.061, 0.445, 0.048, 0.023, light, glow);
    }
    box(-0.637, y - 0.006, 0.28, 0.654, 0.12, 0.117, iron);
    box(-0.878, y - 0.028, 0.28, 0.295, 0.19, 0.147, paint);
    box(-1.042, y - 0.035, 0.28, 0.05, 0.24, 0.161, coal);
    box(-0.079, y, 0.28, 0.773, 0.203, 0.18, paint);
    box(0.357, y, 0.28, 0.561, 0.156, 0.141, iron);
    beam([-0.314, y - 0.05, 0.28], [-0.416, y - 0.312, 0.28], 0.111, coal);
    box(-0.206, y + 0.091, 0.28, 0.524, 0.055, 0.125, coal);
    // Recessed trigger group and the short bridge beneath the receiver.
    box(-0.202, y - 0.196, 0.28, 0.288, 0.033, 0.058, iron);
    beam([-0.088, y - 0.202, 0.28], [-0.038, y - 0.084, 0.28], 0.031, iron);
    beam([-0.217, y - 0.075, 0.28], [-0.178, y - 0.167, 0.28], 0.029, steel);
    mark(-0.174, y + 0.019, 0.374, 0.217, 0.059, iron);
    mark(-0.131, y + 0.019, 0.377, 0.098, 0.019, steel, metal);
    for (const x of [-0.369, 0.219]) mark(x, y - 0.021, 0.374, 0.036, 0.036, brass, metal);
    for (let i = 0; i < 6; i++) mark(-0.957 + i * 0.034, y - 0.029, 0.356, 0.016, 0.117, coal, 1, 0.023);
    box(reach - 0.021, y + 0.022, 0.28, 0.029, 0.126, 0.123, coal);
    for (let i = 0; i < 4; i++) mark(0.335 + i * 0.058, y + 0.013, 0.354, 0.034, 0.097, coal, 1, 0.02);
    tube([0.61, y + 0.022, 0.28], [reach, y + 0.022, 0.28], index === 0 ? 0.055 : 0.037, steel, 6);
    box(reach - 0.035, y + 0.022, 0.28, 0.117, 0.106, 0.102, iron);
    if (index === 0) {
      box(0.37, y - 0.093, 0.28, 0.796, 0.072, 0.098, steel);
      box(0.254, y - 0.085, 0.29, 0.44, 0.114, 0.174, coal);
      for (let i = 0; i < 6; i++) mark(0.1 + i * 0.061, y - 0.088, 0.38, 0.016, 0.08, steel);
      box(0.805, y + 0.091, 0.28, 0.052, 0.074, 0.039, light);
    } else if (index === 1) {
      beam([0.036, y - 0.066, 0.28], [0.113, y - 0.323, 0.28], 0.143, iron);
      box(0.114, y - 0.312, 0.28, 0.162, 0.057, 0.167, paint);
      box(-0.083, y + 0.179, 0.28, 0.175, 0.131, 0.116, coal);
      mark(-0.076, y + 0.197, 0.341, 0.083, 0.046, glass);
      box(0.439, y - 0.135, 0.28, 0.076, 0.17, 0.08, coal);
    } else {
      box(-0.071, y - 0.151, 0.28, 0.244, 0.133, 0.144, iron);
      box(-0.165, y + 0.138, 0.28, 0.227, 0.11, 0.086, steel);
      tube([-0.474, y + 0.203, 0.28], [0.173, y + 0.203, 0.28], 0.059, coal, 6);
      tube([0.056, y + 0.203, 0.28], [0.204, y + 0.203, 0.28], 0.087, paint, 6);
      box(-0.799, y + 0.074, 0.28, 0.281, 0.063, 0.151, coal);
    }
  }
}

function keypad({ box, mark }: Bay, x: number, y: number, light: string, front = 0.514) {
  box(x, y, front - 0.047, 0.197, 0.31, 0.094, coal);
  mark(x, y + 0.101, front + 0.003, 0.142, 0.043, light, glow);
  for (let i = 0; i < 9; i++)
    mark(x + ((i % 3) - 1) * 0.052, y + 0.033 - Math.floor(i / 3) * 0.061, front + 0.003, 0.035, 0.04, steel, metal);
}

function attachments(bay: Bay) {
  const { box, tube, mark, shelf, beam } = bay;
  const [base, red, trim, light] = finish.black;
  shelf(1.168, 1.922);
  shelf(1.862, 1.922);
  // Bonded side locker. A recessed keypad and interlocking slide bolts.
  box(0.953, 1.549, 0.259, 0.644, 1.998, 0.374, red);
  box(0.938, 1.551, 0.451, 0.523, 1.786, 0.027, iron);
  for (const y of [0.918, 2.142]) {
    box(0.96, y, 0.481, 0.608, 0.107, 0.067, coal);
    box(1.086, y, 0.518, 0.204, 0.064, 0.034, steel);
    for (let i = 0; i < 3; i++) mark(0.729 + i * 0.074, y, 0.517, 0.036, 0.094, light, 1, 0.056);
  }
  keypad(bay, 0.841, 1.533, light);
  box(1.102, 1.542, 0.503, 0.053, 0.399, 0.079, steel);
  // Two sights present their coated glass to the aisle.
  for (const [index, x] of [-0.927, -0.267].entries()) {
    const y = 1.466 + index * 0.066;
    box(x, 1.208, 0.274, 0.423, 0.08, 0.379, base);
    box(x, 1.332, 0.268, 0.12, 0.204, 0.144, steel);
    tube([x, y, 0.103], [x, y, 0.429], 0.141, coal);
    tube([x, y, 0.393], [x, y, 0.464], 0.166, index ? trim : steel);
    tube([x, y, 0.465], [x, y, 0.476], 0.121, '#346870');
    mark(x - 0.045, y + 0.046, 0.479, 0.049, 0.056, glass, glow, 0.029);
    box(x, y + 0.155, 0.325, 0.087, 0.067, 0.081, steel);
  }
  // Open reflex arch beside the scopes and a row of illuminated rail modules.
  box(0.296, 1.239, 0.286, 0.303, 0.141, 0.283, steel);
  for (const edge of sides) box(0.296 + edge * 0.12, 1.41, 0.34, 0.047, 0.219, 0.101, iron);
  box(0.296, 1.535, 0.34, 0.288, 0.053, 0.101, iron);
  mark(0.296, 1.258, 0.431, 0.065, 0.029, trim, glow);
  for (let i = 0; i < 3; i++) {
    const x = -1.012 + i * 0.594;
    box(x, 1.901, 0.292, 0.401, 0.078, 0.311, coal);
    box(x, 2.017, 0.283, 0.274, 0.173, 0.325, i === 1 ? steel : iron);
    tube([x, 2.017, 0.443], [x, 2.017, 0.486], 0.058, coal, 6);
    mark(x, 2.017, 0.489, 0.056, 0.056, i === 1 ? glass : trim, glow);
    box(x, 2.125, 0.31, 0.166, 0.044, 0.108, steel);
  }
  // Magazines in a divided bin and a pair of canted rail grips.
  for (let i = 0; i < 5; i++) {
    const x = -1.139 + 0.204 * i;
    box(x, 0.761, 0.28, 0.154, 0.421, 0.274, i % 2 ? steel : iron);
    box(x, 0.966, 0.28, 0.18, 0.051, 0.308, coal);
    mark(x, 0.861, 0.421, 0.037, 0.142, base);
  }
  for (const x of [0.067, 0.381]) {
    beam([x - 0.071, 0.55, 0.31], [x + 0.041, 0.899, 0.31], 0.108, iron);
    box(x + 0.041, 0.926, 0.31, 0.189, 0.074, 0.16, steel);
  }
  box(-0.336, 0.61, 0.461, 1.842, 0.12, 0.049, red);
}

function salvage({ box, tube, mark, beam, shelf }: Bay) {
  const [base, mid, trim, honey] = finish.tailor;
  shelf(1.243);
  // Wire drums on wall spindles. The open hubs expose the steel axle.
  for (const [index, x] of [-0.877, -0.058, 0.807].entries()) {
    tube([x, 0.867, 0.082], [x, 0.867, 0.406], 0.215, index ? copper : brass);
    for (const depth of [0.079, 0.39]) tube([x, 0.867, depth], [x, 0.867, depth + 0.04], 0.284, iron);
    tube([x, 0.867, 0.431], [x, 0.867, 0.47], 0.114, steel);
    tube([x, 0.867, 0.471], [x, 0.867, 0.492], 0.064, coal);
    for (const edge of sides)
      for (const sign of sides)
        mark(
          x + edge * 0.136,
          0.867 + sign * 0.136,
          0.433,
          0.082,
          0.087,
          index ? copper : brass,
          1,
          edge * sign * -0.058,
        );
  }
  // A salvaged fan in a cradle, with swept vanes and a capped shaft.
  const center = -0.676;
  for (const edge of sides)
    beam([center + edge * 0.42, 1.264, 0.278], [center + edge * 0.345, 1.59, 0.278], 0.089, steel);
  tube([center, 1.842, 0.092], [center, 1.842, 0.402], 0.538, steel, 12);
  tube([center, 1.842, 0.403], [center, 1.842, 0.418], 0.459, coal, 12);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const blade = (radius: number, offset: number): V => [
      center + radius * Math.cos(angle + offset),
      1.842 + radius * Math.sin(angle + offset),
      0.473,
    ];
    beam(blade(0.114, 0), blade(0.394, 0.277), 0.099, i % 2 ? trim : steel);
  }
  tube([center, 1.842, 0.418], [center, 1.842, 0.534], 0.155, brass);
  tube([center, 1.842, 0.535], [center, 1.842, 0.553], 0.093, iron, 6);
  // Stacks of alloy billets below a shielded anomalous sample.
  box(0.579, 1.902, 0.271, 1.314, 0.065, 0.406, mid);
  box(-0.045, 1.557, 0.279, 0.064, 0.627, 0.386, iron);
  for (const [index, x] of [0.311, 0.902].entries()) {
    for (let i = 0; i < 3 + index; i++) {
      box(x, 1.31 + i * 0.135, 0.303, 0.504, 0.135, 0.327, index ? copper : steel);
      mark(x - 0.11, 1.31 + i * 0.135, 0.47, 0.066, 0.129, base, 1, 0.064);
      mark(x + 0.126, 1.31 + i * 0.135, 0.47, 0.11, 0.039, ivory);
    }
    tube([x, 1.94, 0.301], [x, 2.388, 0.301], 0.144, index ? violet : honey, 6, glow);
    for (const y of [1.934, 2.316]) tube([x, y, 0.301], [x, y + 0.085, 0.301], 0.174, mid, 6);
    for (const edge of sides) box(x + edge * 0.114, 2.169, 0.384, 0.035, 0.329, 0.046, steel);
  }
}

function reclaim(bay: Bay) {
  const { box, mark, beam, tube } = bay;
  const [base, plum, trim, honey] = finish.tailor;
  // The return press has a toothed ram, an open throat and a roller bed.
  box(-0.32, 0.765, 0.294, 1.86, 0.43, 0.439, plum);
  box(-0.32, 2.284, 0.29, 1.86, 0.423, 0.42, plum);
  box(-0.32, 1.241, 0.151, 1.783, 1.329, 0.132, iron);
  for (const edge of sides) {
    const x = -0.32 + 0.831 * edge;
    box(x, 1.539, 0.332, 0.152, 1.19, 0.355, steel);
    box(x, 1.529, 0.486, 0.129, 0.755, 0.074, iron);
    tube([-0.32 + edge * 0.423, 1.701, 0.358], [-0.32 + edge * 0.423, 2.098, 0.358], 0.089, steel);
    tube([-0.32 + edge * 0.423, 1.94, 0.358], [-0.32 + edge * 0.423, 2.116, 0.358], 0.128, coal);
    box(-0.32 + edge * 0.714, 2.3, 0.514, 0.087, 0.113, 0.064, honey, glow);
  }
  box(-0.32, 1.717, 0.345, 1.426, 0.162, 0.371, coal);
  for (let i = 0; i < 8; i++) {
    const x = -0.935 + i * 0.175;
    box(x, 1.597, 0.335, 0.108, 0.104, 0.267, steel);
    mark(x, 1.716, 0.534, 0.086, 0.145, honey, 1, 0.078);
    tube([x, 0.993, 0.237], [x, 0.993, 0.53], 0.081, steel, 6);
  }
  box(-0.32, 0.759, 0.522, 1.463, 0.239, 0.044, iron);
  for (let i = 0; i < 12; i++) {
    mark(-0.926 + i * 0.11, 0.759, 0.547, 0.043, 0.16, coal);
    mark(-0.925 + i * 0.11, 2.286, 0.503, 0.044, 0.176, base, 1, 0.077);
  }
  // Junction box feeding a separate sorting console and recovery drawer.
  box(0.945, 1.312, 0.247, 0.575, 1.529, 0.33, iron);
  box(0.945, 0.819, 0.423, 0.534, 0.484, 0.138, trim);
  box(0.945, 0.908, 0.501, 0.292, 0.05, 0.055, steel);
  box(0.945, 1.816, 0.401, 0.584, 0.516, 0.132, plum);
  mark(0.945, 1.816, 0.47, 0.497, 0.371, base);
  for (let i = 0; i < 7; i++) {
    const h = 0.04 + ((i * 5) % 7) * 0.038;
    mark(0.764 + i * 0.061, 1.665 + h / 2, 0.474, 0.039, h, i > 4 ? violet : honey, glow);
  }
  keypad(bay, 0.836, 1.312, honey, 0.498);
  tube([1.082, 1.33, 0.403], [1.082, 1.33, 0.516], 0.081, copper);
  for (const [i, tint] of [copper, steel].entries()) {
    const x = 0.885 + i * 0.176;
    const y = 2.356 + i * 0.09;
    beam([x, 2.059, 0.324], [x, y, 0.324], 0.068, tint);
    beam([x + 0.033, y, 0.324], [0.581, y, 0.324], 0.068, tint);
  }
}

function colours({ box, beam, mark, shelf }: Bay) {
  const [base, body, trim, light] = finish.atelier;
  // Four unfurled banners and rolls of dyed fabric, kept clear of the aisle.
  shelf(1.01);
  box(0, 2.386, 0.31, 2.535, 0.049, 0.078, brass);
  for (const [i, tint] of ['#a54942', '#2c6198', '#317654', '#715490'].entries()) {
    const x = (i - 1.5) * 0.615;
    box(x, 1.805, 0.314, 0.533, 1.163, 0.062, tint, 2);
    mark(x, 1.285, 0.349, 0.527, 0.046, trim);
    mark(x, 2.186, 0.349, 0.527, 0.038, ivory);
    for (const side of sides) {
      mark(x + side * 0.209, 1.815, 0.349, 0.021, 1.14, body);
      box(x + side * 0.151, 2.355, 0.309, 0.056, 0.114, 0.112, base, 2);
      const y = 1.819;
      beam([x, y + 0.262, 0.369], [x + side * 0.137, y, 0.369], 0.033, ivory);
      beam([x, y - 0.262, 0.369], [x + side * 0.137, y, 0.369], 0.033, ivory);
    }
    mark(x, 1.819, 0.356, 0.042, 0.154, light);
    for (let row = 0; row < 3; row++) {
      box(x, 0.611 + row * 0.124, 0.31, 0.567, 0.122, 0.362, row === 1 ? body : tint, 2);
      mark(x - 0.129, 0.611 + row * 0.124, 0.497, 0.049, 0.122, ivory);
    }
  }
}

const stock = {
  atelier: [colours, fittings],
  convenience: [supplies, fittings],
  black: [longGuns, attachments],
  tailor: [salvage, reclaim],
} as const;

export function shopFixtures(mesh: DistrictMesh, id: ShopDesign, halfWidth = shopWidth) {
  const [left, right] = stock[id];
  left(bay(mesh, id, -1, halfWidth));
  right(bay(mesh, id, 1, halfWidth));
}
