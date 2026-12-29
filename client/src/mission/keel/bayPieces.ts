// What the higher levels of the bays add under the hull: a launch bay, and a freight rack with its crane.
import { type Kit, type Point, ring } from './kit.ts';

/** An open launch bay under the bow: a flight deck with two mouths a side, a drop pod in each, and approach lights. */
export function launchBay(kit: Kit): void {
  const [roof, deck] = [-2.2, -3.02];
  // The housing that hangs from the belly, drawn to a wedge at the bow.
  kit.loft(
    [
      ring('x', -7.7, [-2, 0], [0.26, 1.5], 0.08),
      ring('x', -7.05, [-1.98, 0], [0.5, 2.7], 0.16),
      ring('x', -3.1, [-1.98, 0], [0.5, 2.7], 0.16),
      ring('x', -2.62, [-1.92, 0], [0.34, 2.1], 0.1),
    ],
    (_ring, side) => (side === 1 || side === 5 ? 'hullB' : side % 2 ? 'plate' : 'plateEdge'),
  );
  // The flight deck, wider than the housing, and the coaming round it.
  kit.loft(
    [
      ring('x', -8, [deck - 0.07, 0], [0.1, 1.5], 0.03),
      ring('x', -7.2, [deck - 0.08, 0], [0.16, 3.5], 0.05),
      ring('x', -2.9, [deck - 0.08, 0], [0.16, 3.5], 0.05),
      ring('x', -2.45, [deck - 0.07, 0], [0.1, 2.6], 0.03),
    ],
    'plate',
  );
  kit.loft(
    [
      ring('x', -7, [deck - 0.22, 0], [0.12, 1.4], 0.05),
      ring('x', -6.7, [deck - 0.26, 0], [0.26, 1.8], 0.1),
      ring('x', -3.3, [deck - 0.26, 0], [0.26, 1.8], 0.1),
      ring('x', -3, [deck - 0.22, 0], [0.12, 1.4], 0.05),
    ],
    'hullC',
  );
  // Fore and aft of the mouths, and the wall between the two sides.
  kit.loft(
    [
      ring('x', -7.45, [-2.7, 0], [0.42, 0.9], 0.1),
      ring('x', -6.95, [-2.6, 0], [0.84, 2.1], 0.16),
      ring('x', -6.4, [-2.6, 0], [0.84, 2.3], 0.16),
    ],
    (_ring, side) => (side === 3 || side === 7 ? 'hullA' : 'plateEdge'),
  );
  kit.block([-3.12, -2.6, 0], [0.62, 0.86, 2.3], 'hullA', 0.12);
  kit.block([-4.95, -2.6, 0], [3, 0.84, 0.3], 'recess', 0);
  for (const x of [-6.1, -5.6, -4.3, -3.75]) kit.block([x, -2.62, 0], [0.12, 0.8, 0.44], 'gun', 0.02);
  // The bow's window, the control room over the deck.
  kit.windows([-7.18, -2.5, -0.62], [-7.18, -2.5, 0.62], 0.16, 7, [-1, 0.1, 0]);
  kit.both((side) => {
    // Three pillars a side, the rolled door in the lintel over each mouth, and its stripe.
    for (const x of [-6.34, -4.95, -3.52]) {
      kit.block([x, -2.6, 1.12], [0.17, 0.84, 0.24], 'plateEdge');
      kit.block([x, -2.6, 1.25], [0.09, 0.7, 0.05], 'paint', 0);
    }
    for (const [x, long] of [
      [-5.645, 1.22],
      [-4.235, 1.26],
    ] as const) {
      kit.turned(
        [x - long / 2, roof - 0.09, 1.2],
        [1, 0, 0],
        [
          [0, 0.1],
          [long, 0.1],
        ],
        'gun',
        { sides: 8 },
      );
      kit.block([x, roof - 0.2, 1.24], [long, 0.07, 0.05], 'stripe', 0);
      kit.lamp([x, roof - 0.07, 0.78], [long * 0.84, 0.03, 0.05], 'litWarm');
      kit.lamp([x, roof - 0.07, 0.36], [long * 0.84, 0.03, 0.05], 'litCold');
      // The pod on its cradle, nose out, and the rails it leaves by.
      for (const z of [-0.14, 0.14]) kit.block([x + z, deck + 0.03, 1.04], [0.04, 0.05, 1.3], 'copper', 0);
      kit.block([x, deck + 0.11, 0.72], [0.4, 0.14, 0.5], 'coal', 0.03);
      const pod = [
        [0, 0.1],
        [0.08, 0.21],
        [0.52, 0.235],
        [0.66, 0.21],
        [0.86, 0.1],
        [0.9, 0.03],
      ] as const;
      const skins = ['engine', 'plate', 'paint', 'gun', 'glass'];
      kit.turned([x, deck + 0.4, 0.34], [0, 0, 1], pod, (part) => skins[part] ?? 'gun', { sides: 10 });
      for (const turn of [0.7, 2.44, 3.84, 5.58])
        kit.block(
          [x + 0.27 * Math.cos(turn), deck + 0.4 + 0.27 * Math.sin(turn), 0.5],
          [0.07, 0.07, 0.26],
          'plateEdge',
          0.01,
        );
    }
    // Lamps down the wall behind the pods.
    for (const at of [-5.86, -5.4, -4.52, -4.02]) kit.lamp([at, -2.62, 0.165], [0.05, 0.6, 0.03], 'litWarm');
    // The rolled edge of the roof, the deck's lamps, and the lines painted out to its lip.
    kit.block([-4.95, roof + 0.03, 1.32], [3.1, 0.12, 0.14], 'paint', 0.03);
    for (let i = 0; i < 10; i++)
      kit.lamp([-7 + i * 0.44, deck + 0.02, 1.68], [0.12, 0.035, 0.05], i % 3 ? 'litCold' : 'litAmber');
    for (const x of [-6.26, -5.03, -4.87, -3.6]) kit.block([x, deck + 0.004, 1.42], [0.05, 0.012, 0.5], 'stripe', 0);
    // The approach booms, a lamp at the end of each: green to one side, red to the other.
    kit.beam([-7.3, -2.62, 0.7], [-8.35, -2.72, 1.34], 0.07, 'gun');
    kit.beam([-7.3, -2.9, 0.9], [-8.1, -2.76, 1.2], 0.04, 'gun');
    kit.block([-8.38, -2.72, 1.36], [0.16, 0.12, 0.12], 'plateEdge');
    kit.lamp([-8.48, -2.72, 1.36], [0.06, 0.08, 0.08], side > 0 ? 'litBeacon' : 'litPilot');
    // The brackets that carry it, and the exhausts under the deck.
    for (const x of [-6.6, -5.2, -3.4]) kit.beam([x, -1.62, 1.62], [x, -2.02, 1.22], 0.16, 'plateEdge', 0.1);
    for (const x of [-6.2, -4.95, -3.7])
      kit.turned(
        [x, deck - 0.36, 0.5],
        [0, -1, 0],
        [
          [0, 0.13],
          [0.09, 0.17],
        ],
        'engine',
        { sides: 8 },
      );
    kit.block([-4.95, deck - 0.3, 0.93], [2.6, 0.08, 0.06], 'vent', 0);
  });
}

/** A freight rack under the midships: two frames of containers, one of them a tank and one bay empty, and the crane
 *  that loads it, folded beneath. */
export function freightRack(kit: Kit): void {
  const [left, right, high, low] = [1.02, 3.28, -1.98, -3.14];
  kit.loft(
    [
      ring('x', left - 0.2, [high + 0.06, 0], [0.16, 1.2], 0.05),
      ring('x', left + 0.05, [high + 0.05, 0], [0.24, 1.7], 0.08),
      ring('x', right - 0.05, [high + 0.05, 0], [0.24, 1.7], 0.08),
      ring('x', right + 0.16, [high + 0.06, 0], [0.16, 1.2], 0.05),
    ],
    'hullC',
  );
  kit.block([(left + right) / 2, low, 0], [right - left + 0.3, 0.12, 0.5], 'plateEdge');
  for (const x of [left, (left + right) / 2, right]) {
    for (const z of [-0.18, 0.18]) kit.beam([x, high, z], [x, low, z], 0.09, 'gun');
    for (const y of [high - 0.03, -2.56, low + 0.06]) kit.block([x, y, 0], [0.1, 0.08, 2.16], 'gun', 0.015);
    kit.both(() => {
      kit.beam([x, high - 0.04, 1.06], [x, low + 0.04, 1.06], 0.07, 'paint');
      kit.block([x, -2.56, 1.1], [0.16, 0.18, 0.07], 'stripe', 0.015);
    });
  }
  // The bracing between the frames, seen past the empty bay.
  const half = (left + right) / 2;
  for (const [from, to] of [
    [left, half],
    [half, right],
  ] as const) {
    kit.beam([from, high, 0], [to, low, 0], 0.06, 'coal');
    kit.beam([from, low, 0], [to, high, 0], 0.06, 'coal');
  }
  const loads = [
    ['paint', 'hullB', 'tank', 'stripe'],
    ['brass', 'paint', null, 'hullA'],
  ] as const;
  kit.both((side) => {
    for (const [index, load] of loads[side > 0 ? 0 : 1].entries()) {
      const at: Point = [index % 2 ? 2.715 : 1.585, index < 2 ? -2.29 : -2.84, 0.64];
      if (load === 'tank') tank(kit, at);
      else if (load) container(kit, at, load);
      else kit.lamp([at[0], at[1] + 0.21, 0.4], [0.5, 0.03, 0.05], 'litAmber');
    }
  });
  // The crane: its turret aft, its boom laid forward along the keel, the grab at its end.
  kit.turned(
    [right - 0.06, low - 0.04, 0],
    [0, -1, 0],
    [
      [0, 0.22],
      [0.08, 0.24],
      [0.2, 0.2],
    ],
    'gun',
    { sides: 10 },
  );
  kit.block([right - 0.02, low - 0.3, 0], [0.42, 0.2, 0.34], 'paint', 0.05);
  kit.beam([right - 0.2, low - 0.3, 0], [half - 0.1, low - 0.26, 0], 0.15, 'stripe', 0.13);
  kit.beam([half - 0.1, low - 0.24, 0], [left + 0.15, low - 0.34, 0], 0.1, 'plateEdge', 0.1);
  kit.beam([right - 0.25, low - 0.42, 0], [half + 0.25, low - 0.33, 0], 0.05, 'copper');
  kit.block([half - 0.1, low - 0.26, 0], [0.2, 0.2, 0.24], 'gun', 0.04);
  kit.block([left + 0.1, low - 0.36, 0], [0.18, 0.14, 0.3], 'gun', 0.03);
  for (const z of [-0.12, 0.12])
    kit.beam([left + 0.06, low - 0.38, z], [left - 0.12, low - 0.5, z * 1.5], 0.05, 'coal');
  kit.lamp([right + 0.2, low - 0.3, 0], [0.04, 0.08, 0.16], 'litAmber');
}

/** A freight container, ribbed, its corners cast, and strapped down. */
function container(kit: Kit, [x, y, z]: Point, skin: string): void {
  const [long, tall, deep] = [1.02, 0.47, 0.8];
  kit.block([x, y, z], [long, tall, deep], skin, 0.02);
  const face = z + deep / 2;
  for (let i = 0; i < 7; i++) kit.block([x - 0.42 + i * 0.14, y, face], [0.05, tall - 0.12, 0.04], skin, 0);
  for (const rise of [-1, 1]) {
    kit.block([x, y + (rise * (tall - 0.05)) / 2, face], [long + 0.02, 0.055, 0.06], 'plateEdge', 0.01);
    for (const end of [-1, 1])
      kit.block([x + (end * long) / 2, y + (rise * (tall - 0.07)) / 2, face - 0.02], [0.07, 0.09, 0.1], 'gun', 0.01);
  }
  kit.block([x + 0.28, y, face + 0.015], [0.2, 0.16, 0.03], 'mark', 0);
}

/** A tank of the same size, in its own cage. */
function tank(kit: Kit, [x, y, z]: Point): void {
  const shell = [
    [0, 0.08],
    [0.05, 0.19],
    [0.12, 0.225],
    [0.88, 0.225],
    [0.95, 0.19],
    [1, 0.08],
  ] as const;
  kit.turned([x - 0.5, y, z], [1, 0, 0], shell, (part) => (part === 2 ? 'paintLight' : 'plateEdge'), { sides: 12 });
  for (const end of [-0.3, 0, 0.3])
    kit.turned(
      [x + end - 0.02, y, z],
      [1, 0, 0],
      [
        [0, 0.236],
        [0.05, 0.236],
      ],
      end ? 'gun' : 'copper',
      { sides: 12 },
    );
  for (const rise of [-0.21, 0.21])
    kit.beam([x - 0.51, y + rise, z + 0.32], [x + 0.51, y + rise, z + 0.32], 0.045, 'gun');
  for (const end of [-0.5, 0.5]) kit.beam([x + end, y - 0.22, z + 0.32], [x + end, y + 0.22, z + 0.32], 0.045, 'gun');
}

/** Landing skids that fold around the cargo bay, carrying the outer door's
 *  hydraulic rams and leaving a clear line down the middle for the lift. */
export function cargoSill(kit: Kit): void {
  kit.both(() => {
    const ends = [-2.15, 0.4];
    for (const [n, x] of ends.entries()) {
      const foot = x + (n ? -0.18 : 0.18);
      kit.beam([x, -1.53, 1.49], [foot, -2.55, 1.79], 0.18, 'paint', 0.22);
      kit.beam([x, -1.99, 1.48], [foot, -2.53, 1.74], 0.065, 'copper');
      kit.beam([foot, -2.54, 1.74], [foot, -2.21, 0.89], 0.115, 'plateEdge');
      kit.turned(
        [foot, -2.48, 1.59],
        [0, 0, 1],
        [
          [0, 0.15],
          [0.31, 0.15],
          [0.34, 0.09],
        ],
        'gun',
        { sides: 8 },
      );
      kit.lamp([foot, -2.48, 1.93], [0.085, 0.085, 0.035], 'litAmber');
    }
    kit.loft(
      [
        ring('x', -2.43, [-2.45, 1.8], [0.11, 0.2], 0.04),
        ring('x', -2.08, [-2.63, 1.8], [0.23, 0.29], 0.055),
        ring('x', 0.31, [-2.63, 1.8], [0.23, 0.29], 0.055),
        ring('x', 0.6, [-2.53, 1.8], [0.11, 0.22], 0.04),
      ],
      (part, side) => (part !== 1 ? 'stripe' : side === 1 ? 'paintDark' : side === 3 ? 'coal' : 'plateEdge'),
    );
    kit.block([-0.88, -2.27, 1.65], [1.59, 0.22, 0.22], 'vent', 0.045);
    for (const x of [-1.56, -1.22, -0.88, -0.54, -0.2])
      kit.beam([x, -2.18, 1.74], [x + 0.09, -2.39, 1.78], 0.051, 'brass');
    kit.lamp([-0.88, -2.62, 1.947], [1.31, 0.036, 0.02], 'litCold');
  });
}
