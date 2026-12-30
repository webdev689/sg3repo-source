// Stock on the Atelier's two long walls. Products on display are props.
// The counter still owns the day's offers and fitted cosmetics.
import type { DistrictMesh } from './districtMesh.ts';
import { brass, coal, glow, iron, metal, sides, steel } from './industrialFrame.ts';
import { shopWidth } from './marketPlan.ts';
import { finish } from './marketSigns.ts';
import type { V } from './raumPath.ts';

const ivory = '#f0e9cd';

// Face each bay from the aisle. X runs across the shelves, Y is measured
// from the floor and depth runs from the wall toward the viewer.
function bay(mesh: DistrictMesh, side: number) {
  const [base, mid, trim, light] = finish.atelier;
  const point = (x: number, y: number, depth: number): V => [side * (shopWidth - depth), y, -2.35 + side * x];
  function box(x: number, y: number, depth: number, w: number, h: number, thick: number, color: string, mat = metal) {
    mesh.box(...point(x, y, depth), thick, h, w, color, mat);
  }
  function beam(a: V, b: V, width: number, color: string, mat = metal) {
    mesh.beam(point(...a), point(...b), width, color, mat);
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
  return { box, beam, mark, shelf };
}

type Bay = ReturnType<typeof bay>;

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

export function shopFixtures(mesh: DistrictMesh) {
  colours(bay(mesh, -1));
  fittings(bay(mesh, 1));
}
