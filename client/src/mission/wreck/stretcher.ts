// The transfer ring's collapsed crash seat. The cushion lip is a handhold at y=.36 m.
// The seat is anchored in front of the hatch, at the recruit's wake position.
import type { G } from '../render/g.ts';
import { abyss, brass, plate } from './insignia.ts';
import { black, copper, dark, edge, iron, steel, wire } from './kit.ts';

export function stretcher(g: G) {
  const cloth = '#423d35',
    welt = '#776349',
    rubbed = '#927657',
    split = '#201e1d';
  // Broken slide, bent feet, exposed travel pistons and paired anchor bolts.
  g.box(0.065, 0.029, 0.44, 1.25, 0.046, 0.84, abyss);
  g.box(0.07, 0.118, 0.45, 0.96, 0.17, 0.52, dark);
  for (const sign of [-1, 1]) {
    const x = 0.065 + sign * 0.425;
    g.box(x, 0.071, 0.45, 0.174, 0.102, 0.78, iron);
    g.box(x, 0.116, 0.45, 0.134, 0.031, 0.71, plate);
    g.rod([x, 0.127, 0.167], [x, 0.127, 0.747], 0.042, steel, 6);
    g.rod([x, 0.112, 0.54], [x, 0.281, 0.65], 0.086, iron);
    g.rod([x, 0.112, 0.32], [x, 0.281, 0.21], 0.069, dark);
    for (const z of [0.111, 0.784]) g.rod([x, 0.127, z], [x, 0.156, z], 0.046, steel);
  }
  // Blunt cushion and its sheared front bar. The recruit pushes off the sash at x=.465.
  g.box(0.065, 0.226, 0.39, 1.115, 0.093, 0.602, black);
  g.box(0.065, 0.272, 0.374, 1.13, 0.061, 0.589, iron);
  g.box(0.065, 0.249, 0.071, 1.01, 0.027, 0.029, edge);
  g.box(0.065, 0.323, 0.32, 1.048, 0.087, 0.537, cloth);
  g.box(0.065, 0.349, 0.052, 1.007, 0.022, 0.019, welt);
  for (let j = 0; j < 12; j++) {
    g.box(0.066 + (j - 5.5) * 0.082, 0.32, 0.046, 0.01, 0.028, 0.012, split);
    if (j !== 8 && j !== 11) g.box(0.083 + (j - 5.5) * 0.082, 0.338, 0.043, 0.024, 0.007, 0.01, rubbed);
  }
  // Tipped back pad. The panel leans toward the damaged side. The upper rail is split.
  const lean = -0.092,
    cant = 0.19;
  g.box(0.126, 0.803, 0.568, 1.086, 0.96, 0.182, dark, 0, cant, lean);
  g.box(0.122, 0.797, 0.469, 0.961, 0.934, 0.088, black, 0, cant, lean);
  for (let j = 0; j < 5; j++) {
    const y = 0.455 + 0.164 * j,
      x = 0.097 + 0.015 * j,
      z = 0.356 + 0.031 * j;
    g.box(x, y, z, 0.842 - j * 0.011, 0.154, 0.122, cloth, 0, cant, lean);
    g.box(x, y + 0.062, z - 0.05, 0.817 - j * 0.011, 0.012, 0.025, welt, 0, cant, lean);
    g.box(x - 0.202, y + 0.015, z - 0.061, 0.022, 0.109, 0.013, split, 0, cant, lean);
    if (j === 1 || j === 3) g.box(x + 0.286, y - 0.013, z - 0.062, 0.168, 0.018, 0.012, rubbed, 0, cant, lean - 0.17);
  }
  g.box(0.162, 1.237, 0.543, 0.65, 0.168, 0.173, cloth, 0, cant, lean);
  g.box(0.167, 1.325, 0.568, 0.61, 0.036, 0.138, black, 0, cant, lean);
  // Harness left hanging from its upper mounts. A failed latch droops onto the right rail.
  for (const sign of [-1, 1]) {
    const x = 0.14 + sign * 0.451;
    const reach = sign === 1 ? 1.071 : 1.274;
    const a = x - 0.075,
      b = x + 0.025;
    g.rod([a, 0.25, 0.465], [b, reach, 0.661], 0.088, plate, 8);
    g.rod([a, 0.29, 0.382], [b, reach, 0.577], 0.036, edge, 6);
    for (const h of [0.52, 0.83, 1.01]) {
      const cx = a + (0.1 * (h - 0.25)) / (reach - 0.25),
        z = 0.44 + (h - 0.25) * 0.19;
      g.box(cx, h, z, 0.163, 0.123, 0.162, iron, 0, cant, lean);
      g.rod([cx, h, z - 0.08], [cx, h, z - 0.104], 0.053, black, 8);
      g.rod([cx, h, z - 0.103], [cx, h, z - 0.115], 0.026, steel, 6);
    }
    const x0 = x - 0.117 * sign;
    g.box(x0, reach - 0.016, 0.475, 0.126, 0.067, 0.104, steel, 0, cant, lean);
    const end = x0 + sign * 0.132;
    g.rod([x0, reach - 0.06, 0.414], [end, reach - 0.461, 0.194], 0.033, '#675339', 5);
    g.box(end, reach - 0.469, 0.19, 0.099, 0.089, 0.049, dark, 0, 0.172, sign * 0.21);
    g.box(end, reach - 0.473, 0.157, 0.065, 0.041, 0.018, '#a68352', 0, 0.172, sign * 0.21);
  }
  g.box(-0.337, 1.372, 0.682, 0.191, 0.272, 0.146, iron, 0, cant, -0.176);
  g.box(-0.342, 1.388, 0.589, 0.129, 0.13, 0.052, black, 0, cant, -0.176);
  g.box(-0.347, 1.393, 0.555, 0.057, 0.035, 0.022, '#e89757', 0, cant, -0.176);
  for (let j = 0; j < 5; j++) {
    g.box(
      -0.338 + j * 0.015,
      1.176 - j * 0.037,
      0.481 - j * 0.012,
      0.084,
      0.017,
      0.018,
      j % 2 ? dark : brass,
      0,
      cant,
      lean,
    );
  }
  g.box(0.604, 1.021, 0.523, 0.148, 0.34, 0.137, iron, 0, cant, -0.28);
  g.box(0.629, 1.17, 0.552, 0.071, 0.117, 0.087, black, 0, cant, -0.37);
  // A torn umbilical, pressure return and hanging cable around the broken mounting lug.
  wire(
    g,
    [
      [0.604, 1.11, 0.55],
      [0.666, 1.263, 0.487],
      [0.785, 1.145, 0.39],
      [0.763, 0.78, 0.36],
      [0.581, 0.31, 0.367],
    ],
    0.028,
    black,
  );
  wire(
    g,
    [
      [0.655, 1.157, 0.545],
      [0.685, 1.312, 0.492],
      [0.733, 1.3, 0.47],
      [0.824, 0.953, 0.412],
    ],
    0.015,
    copper,
  );
  g.rod([0.824, 0.953, 0.412], [0.832, 0.917, 0.408], 0.017, '#b88966');
  wire(
    g,
    [
      [-0.348, 1.408, 0.677],
      [-0.499, 1.31, 0.679],
      [-0.618, 0.807, 0.586],
      [-0.547, 0.36, 0.432],
      [-0.365, 0.207, 0.31],
    ],
    0.036,
    black,
  );
  wire(
    g,
    [
      [-0.292, 1.375, 0.668],
      [-0.422, 1.143, 0.703],
      [-0.571, 0.765, 0.522],
      [-0.423, 0.291, 0.41],
    ],
    0.018,
    copper,
  );
}
