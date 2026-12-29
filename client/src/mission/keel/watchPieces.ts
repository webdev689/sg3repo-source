// Work surfaces fitted to the two lift rails, the drive wall and its bench,
// and the short ends of the chart. Keep the walk and the live glass clear.
import { watchStations } from '../../platform/watchStations.ts';
import type { Piece } from './hullPieces.ts';
import { type Kit, type Point, ring } from './kit.ts';

const [port, coupling, plotter, starboard, bench, scanner] = watchStations;

/** The operator can see down over the rail. Two gated levers raise and lower
 *  the hoist on the left. The articulated arm on the right has a grip instead. */
function lift(kit: Kit, { x, z }: typeof port | typeof starboard, arm: boolean) {
  const rail = z + 0.75;
  const at = (u: number, h: number, v: number): Point => [x + u, h, rail + v];
  for (const side of [-1, 1]) {
    kit.beam(at(side * 0.31, 0.7, 0), at(side * 0.31, 1.04, 0.25), 0.072, 'brushed');
    kit.block(at(side * 0.31, 1.015, 0), [0.1, 0.16, 0.17], 'black', 0.012);
  }
  kit.loft(
    [
      ring('y', 1, [x, rail + 0.14], [0.71, 0.33], 0.07),
      ring('y', 1.09, [x, rail + 0.115], [0.91, 0.41], 0.06),
      ring('y', 1.16, [x, rail + 0.115], [0.88, 0.38], 0.05),
    ],
    (section) => (section ? 'amber' : 'plate'),
    { ends: 'black' },
  );
  kit.block(at(0.165, 1.17, 0.1), [0.41, 0.03, 0.27], 'keys', 0);
  // The lit weight scale sits on a sloping back, facing the operator.
  const face = (u: number, rise: number, out: number) => at(u, 1.15 + rise, 0.24 + rise * 0.38 - out);
  kit.beam(face(0.16, 0, 0), face(0.16, 0.2, 0), 0.46, 'plate', 0.07);
  kit.beam(face(0.16, 0.03, 0.041), face(0.16, 0.18, 0.041), 0.4, 'darkGlass', 0.02);
  for (const [n, high] of [0.06, 0.09, 0.05, 0.08, 0.12, 0.1].entries()) {
    const u = 0.01 + n * 0.06;
    kit.inlay(
      face(u, 0.045 + high / 2, 0.057),
      [-0.034, 0, 0],
      [0, -high, -high * 0.38],
      high > 0.11 ? 'litAmber' : 'litGreen',
    );
  }
  if (arm) {
    kit.turned(
      at(-0.205, 1.15, 0.1),
      [0, 1, 0],
      [
        [0, 0.12],
        [0.04, 0.12],
        [0.09, 0.055],
      ],
      'rubber',
      { sides: 8 },
    );
    kit.beam(at(-0.205, 1.23, 0.1), at(-0.23, 1.37, 0.04), 0.065, 'black');
    kit.block(at(-0.23, 1.37, 0.04), [0.11, 0.085, 0.09], 'paint', 0.018);
    kit.lamp(at(-0.23, 1.416, 0.04), [0.05, 0.014, 0.05], 'litAmber');
  } else {
    for (const u of [-0.29, -0.145]) {
      kit.block(at(u, 1.165, 0.11), [0.085, 0.035, 0.28], 'brushed', 0);
      kit.beam(at(u, 1.17, 0.125), at(u, 1.315, 0.08), 0.034, 'plate');
      kit.block(at(u, 1.315, 0.08), [0.115, 0.048, 0.064], u < -0.2 ? 'paint' : 'ivory', 0.012);
    }
  }
}

/** Freight transfer beacons bolted over the rail, outboard of each lift. */
function guides(kit: Kit) {
  for (const { x, z } of [port, starboard]) {
    const p = x + Math.sign(x) * 1.22;
    kit.beam([p, 0.7, z + 0.75], [p, 1.06, z + 1.08], 0.13, 'rib');
    kit.beam([p, 1.02, z + 0.75], [p, 1.02, z + 1.36], 0.13, 'amber');
    kit.block([p, 1.195, z + 1.23], [0.28, 0.38, 0.26], 'plate', 0.055);
    for (const [i, ink] of ['litDim', 'litGreen', 'litAmber'].entries())
      kit.lamp([p, 1.095 + i * 0.097, z + 1.096], [0.168, 0.049, 0.028], ink);
    kit.block([p, 1.4, z + 1.21], [0.31, 0.06, 0.33], 'caution', 0);
  }
}

/** Twin gauges, connected by a pair of copper feeds to the manifolds behind
 *  the wall. The operator's key shelf hangs over the existing kick plate. */
function pressure(kit: Kit) {
  const { x, z } = coupling;
  const at = (depth: number, y: number, u: number): Point => [x + depth, y, z + u];
  kit.block(at(0.98, 0.77, 0), [0.43, 0.8, 0.72], 'service', 0.072);
  kit.block(at(0.763, 0.69, 0), [0.04, 0.38, 0.5], 'grate', 0);
  kit.block(at(0.87, 1.025, 0), [0.595, 0.17, 1.3], 'plate', 0.055);
  kit.block(at(0.69, 1.114, 0), [0.21, 0.021, 0.84], 'keys', 0);
  kit.block(at(0.955, 1.37, 0), [0.22, 0.62, 1.14], 'hullA', 0.07);
  kit.block(at(0.835, 1.37, 0), [0.035, 0.46, 1.03], 'black', 0);
  for (const side of [-1, 1]) {
    const u = 0.262 * side;
    kit.beam(at(1.02, 1.46, u), at(1.82, 1.46, side * 0.88), 0.09, 'copper');
    kit.turned(
      at(0.83, 1.37, u),
      [-1, 0, 0],
      [
        [0, 0.204],
        [0.055, 0.204],
        [0.085, 0.18],
      ],
      'brushed',
      { sides: 14 },
    );
    kit.turned(
      at(0.75, 1.37, u),
      [-1, 0, 0],
      [
        [0, 0.159],
        [0.013, 0.159],
      ],
      'darkGlass',
      { sides: 14 },
    );
    for (let n = -4; n <= 4; n++) {
      const t = n * 0.48;
      kit.inlay(
        at(0.732, 1.37 + 0.128 * Math.cos(t), u + 0.128 * Math.sin(t)),
        [0, 0, 0.02],
        [0, -0.02, 0],
        n === 4 ? 'litRed' : 'litDim',
      );
    }
    kit.beam(at(0.725, 1.35, u), at(0.725, 1.45, u + side * 0.06), 0.016, 'litAmber');
    kit.inlay(at(0.567, 1.018, 0.5 * side), [0, 0, 0.09], [0, -0.032, 0], 'litGreen');
  }
  kit.block(at(0.88, 1.685, 0), [0.33, 0.05, 1.18], 'rib', 0);
  kit.lamp(at(0.72, 1.677, 0), [0.03, 0.026, 0.88], 'litWhite');
}

/** The auxiliary drive's rotor in a cradle at the existing service bench. */
function rotor(kit: Kit) {
  const { x, z } = bench;
  const at = (depth: number, y: number, u: number): Point => [x - depth, y, z + u];
  kit.block(at(1.04, 1.065, 0), [0.8, 0.08, 1.16], 'tread', 0.018);
  for (const u of [-0.28, 0.28]) {
    kit.block(at(1.05, 1.185, u), [0.53, 0.175, 0.066], 'amber', 0.02);
    kit.beam(at(1.05, 1.13, u), at(1.05, 1.38, u), 0.11, 'black');
  }
  kit.turned(
    at(1.05, 1.4, -0.41),
    [0, 0, 1],
    [
      [0, 0.07],
      [0.16, 0.07],
      [0.23, 0.2],
      [0.54, 0.2],
      [0.64, 0.08],
      [0.82, 0.08],
    ],
    (i) => (i === 2 ? 'copper' : 'brushed'),
    { sides: 12 },
  );
  for (const u of [-0.14, -0.04, 0.06, 0.16])
    kit.turned(
      at(1.05, 1.4, u),
      [0, 0, 1],
      [
        [0, 0.226],
        [0.04, 0.226],
      ],
      'plate',
      { sides: 12 },
    );
  for (const u of [-0.48, 0.48]) kit.beam(at(1.28, 1.09, u), at(1.14, 1.89, u), 0.05, 'plate');
  kit.block(at(1.12, 1.89, 0), [0.25, 0.09, 1.05], 'hull', 0.018);
  kit.lamp(at(1.095, 1.842, 0), [0.13, 0.025, 0.85], 'litWhite');
  kit.block(at(0.705, 1.112, 0), [0.12, 0.032, 0.72], 'caution', 0);
}

/** Coil cooling lines descend from the ceiling into each drive coupling.
 *  Bright bands mark the joints in the dark over the spinning faces. */
function chillers(kit: Kit) {
  const { x, z } = coupling;
  for (const side of [-1, 1]) {
    const centre = z + side * 2.02;
    kit.block([x + 1.15, 4.43, centre], [1.08, 0.49, 1.72], 'plate', 0.09);
    for (let n = -1; n <= 1; n++) {
      const a = centre + 0.47 * n;
      kit.turned(
        [x + 0.957, 4.55, a],
        [0, 1, 0],
        [
          [0, 0.19],
          [0.33, 0.19],
          [0.39, 0.135],
          [1.4, 0.135],
          [1.46, 0.19],
          [1.68, 0.19],
        ],
        (i) => (i === 2 ? 'copper' : 'rib'),
        { sides: 8 },
      );
      kit.lamp([x + 0.61, 4.45, a], [0.026, 0.11, 0.33], n ? 'litBlue' : 'litWhite');
      for (const y of [5.1, 5.68]) kit.block([x + 0.957, y, a], [0.33, 0.088, 0.33], 'brushed', 0);
    }
  }
}

type ChartMark = typeof plotter | typeof scanner;

/** A small instrument on the rim. Distances along the face go right and up
 *  from the lower lip. The bezel, lights and switches follow its rake. */
function instrument(kit: Kit, mark: ChartMark, corner: boolean, width: number, height: number, rake: number) {
  const side = Math.sign(mark.x);
  const [nx, nz] = corner ? [side * 0.6, 0.8] : [side, 0];
  const start = mark.x - side * (corner ? 0.77 : 0.685);
  const at = (u: number, v: number, d = 0): Point => [
    start + nz * u + nx * (d - rake * v),
    1.1 + v,
    mark.z + (corner ? 0.52 : 0) - nx * u + nz * (d - rake * v),
  ];
  const rim = (depth: number, shrink: number, cut: number) =>
    ring('z', depth, [0, height / 2], [width - shrink, height - shrink], cut).map(([u, v, d]) => at(u, v, d));
  kit.loft(
    [rim(-0.053, 0.022, 0.026), rim(-0.026, 0, 0.032), rim(-0.009, 0, 0.032), rim(0, 0.016, 0.024)],
    (part) => ['hullA', corner ? 'paint' : 'rib', 'brushed'][part]!,
    { ends: 'plate' },
  );
  const face = (u: number, v: number, w: number, h: number, tile: string, depth = 0.004) =>
    kit.inlay(at(u, v, depth), [nz * w, 0, -nx * w], [nx * rake * h, -h, nz * rake * h], tile);
  face(0, height / 2, width - 0.048, height - 0.038, 'darkGlass', 0.002);
  return { at, face };
}

/** The table's glass ends at x ±1.30. Its steel rim rises to y 1.033.
 *  Anchor the ledge there and keep both the keycaps and screens above it. */
function shelf(kit: Kit, mark: ChartMark) {
  const side = Math.sign(mark.x);
  const at = (depth: number, y: number, u: number): Point => [mark.x - side * depth, y, mark.z + u];
  for (const u of [-0.255, 0.255]) {
    kit.beam(at(1.1, 0.56, u), at(0.702, 1.05, u), 0.06, 'brushed');
    kit.beam(at(0.818, 0.846, u), at(0.695, 0.869, u), 0.05, 'plate');
    kit.beam(at(0.695, 0.864, u), at(0.695, 1.06, u), 0.052, 'rib');
  }
  kit.block(at(0.78, 1.054, 0), [0.274, 0.106, 0.692], 'service', 0.022);
  kit.inlay(at(0.641, 1.055, 0), [0, 0, -side * 0.426], [0, -0.021, 0], 'litDim');
  for (const u of [-0.255, 0.255]) kit.block(at(0.665, 1.117, u), [0.06, 0.022, 0.13], 'brushed', 0);
}

/** Raised plotting keys and a short row of course indicators at the port end. */
function keys(kit: Kit) {
  shelf(kit, plotter);
  const { at, face } = instrument(kit, plotter, false, 0.69, 0.131, 1.26);
  face(0, 0.047, 0.57, 0.054, 'keys');
  for (let i = -3; i <= 3; i++) {
    const u = i * 0.078;
    kit.beam(at(u - 0.032, 0.049, 0.015), at(u + 0.032, 0.049, 0.015), 0.048, i === 2 ? 'amber' : 'edge', 0.029);
    face(u, 0.094, 0.06, 0.012, i === 2 ? 'litAmber' : i < 2 ? 'litBlue' : 'litDim');
  }
}

/** Starboard's spectrum display. A fine amber trace holds each peak
 *  above the two frequency bands. The dials sit in the side cheeks. */
function spectrum(kit: Kit) {
  shelf(kit, scanner);
  const { at, face } = instrument(kit, scanner, false, 0.69, 0.224, 0.78);
  const bars = [2, 3, 6, 8, 3, 2, 4, 7, 11, 9, 4, 1, 2, 3, 6, 5, 2];
  for (const [i, level] of bars.entries()) {
    const u = (i - 8) * 0.027;
    const h = level * 0.011;
    face(u, 0.052 + h * 0.5, 0.018, h, i < 6 ? 'litGreen' : 'litBlue');
    face(u, 0.064 + h, 0.019, 0.006, level > 6 ? 'litAmber' : 'litDim');
  }
  face(0, 0.04, 0.454, 0.006, 'litDim');
  for (const u of [-0.268, 0.268]) {
    kit.turned(
      at(u, 0.066),
      [1, 0.78, 0],
      [
        [0, 0.027],
        [0.03, 0.027],
        [0.039, 0.021],
      ],
      'brushed',
      { sides: 8 },
    );
    for (let i = 0; i < 3; i++) face(u, 0.127 + 0.022 * i, 0.042, 0.01, i ? 'litDim' : 'litWhite');
  }
}

/** A pair of angled command readouts looks back down the passage. Each
 *  saddle hooks under the rim, inside the table's collision radius. */
function command(kit: Kit) {
  for (const mark of [plotter, scanner]) {
    const { at, face } = instrument(kit, mark, true, 0.344, 0.267, 0.09);
    for (const u of [-0.12, 0.12]) {
      const shoe = at(u, -0.191, -0.018);
      kit.beam(at(u, -0.21, -0.19), shoe, 0.046, 'brushed');
      kit.beam(shoe, at(u, -0.052, -0.008), 0.037, 'rib');
      kit.beam(at(u, -0.052, -0.008), at(u, 0.051, -0.031), 0.034, 'brushed');
      kit.beam(at(u * 0.91, -0.034, -0.01), at(u * 1.09, -0.034, -0.01), 0.049, 'amber');
      face(u, 0.222, 0.02, 0.014, 'litWhite');
    }
    // Channel switches sit forward of the lower edge of the display.
    for (let i = -1; i <= 1; i++) {
      const u = i * 0.078;
      kit.beam(at(u, 0.039), at(u, 0.039 + (i ? 0.02 : -0.02), 0.029), 0.017, 'brushed');
      kit.beam(
        at(u - 0.02, i ? 0.059 : 0.019, 0.029),
        at(u + 0.02, i ? 0.059 : 0.019, 0.029),
        0.021,
        i ? 'ivory' : 'amber',
      );
    }
    face(0, 0.081, 0.27, 0.006, 'litDim');
    if (mark === plotter) {
      // Contact plot, with a crosshair about the selected return.
      for (let i = -1; i <= 1; i++) {
        face(0.084 * i, 0.158, 0.004, 0.122, 'litDim');
        face(0, 0.158 + 0.047 * i, 0.242, 0.004, 'litDim');
      }
      for (const [u, v] of [
        [-0.068, 0.115],
        [0.068, 0.145],
        [-0.097, 0.194],
      ] as const)
        face(u, v, 0.014, 0.014, 'litBlue', 0.006);
      face(0, 0.158, 0.053, 0.012, 'litAmber', 0.006);
      face(0, 0.158, 0.012, 0.051, 'litAmber', 0.007);
    } else {
      // A bank of signal bars and the corresponding channel lamps.
      for (const [i, width] of [0.197, 0.124, 0.158, 0.071].entries()) {
        const v = 0.211 - 0.033 * i;
        face(-0.132, v, 0.021, 0.018, i === 3 ? 'litAmber' : 'litGreen');
        face(-0.095 + width / 2, v, width, 0.014, 'litBlue');
        face(0.129, v, 0.014, 0.014, 'litDim');
      }
    }
  }
}

function post(
  station: (typeof watchStations)[number],
  name: string,
  draw: Piece['draw'],
  tier: Piece['tier'] = station.tier,
): Piece {
  const { slot } = station;
  return { name, slot, tier, zone: slot === 'bridge' ? 'command' : 'operations', draw };
}

export const watchPieces: readonly Piece[] = [
  post(port, 'Hoist controls', (kit) => lift(kit, port, false)),
  post(coupling, 'Drive gauges', pressure),
  post(plotter, 'Plotting keys', keys),
  post(starboard, 'Loading arm controls', (kit) => lift(kit, starboard, true)),
  post(bench, 'Rotor bench', rotor),
  post(scanner, 'Spectrum console', spectrum),
  post(port, 'Freight beacons', guides, 3),
  post(coupling, 'Coil feeds', chillers, 3),
  post(plotter, 'Command readouts', command, 3),
];
