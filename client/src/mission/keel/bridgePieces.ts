// What the higher levels of the bridge add over the hull: a sensor array, and a flag deck on the command tower.
import { type Kit, type Point, ring } from './kit.ts';

/** A sensor dish on a yoke over the forebody, with a panel array on each side of its deck and a whip mast behind. */
export function sensorArray(kit: Kit): void {
  const x = -1.2;
  kit.loft(
    [
      ring('y', 1.6, [x + 0.1, 0], [2.5, 1.9], 0.4),
      ring('y', 1.98, [x + 0.1, 0], [2.3, 1.7], 0.4),
      ring('y', 2.08, [x + 0.1, 0], [2, 1.42], 0.36),
    ],
    (part, side) => (part ? 'plateEdge' : side === 3 || side === 7 ? 'hullA' : 'hullB'),
    { ends: 'plate' },
  );
  kit.windows([x - 1.12, 1.84, -0.4], [x - 1.12, 1.84, 0.4], 0.12, 6, [-1, 0.2, 0]);
  // The turntable, and the yoke's two arms.
  kit.turned(
    [x, 2.06, 0],
    [0, 1, 0],
    [
      [0, 0.56],
      [0.06, 0.6],
      [0.14, 0.6],
      [0.2, 0.5],
    ],
    'gun',
    { sides: 16 },
  );
  kit.block([x + 0.06, 2.34, 0], [0.5, 0.18, 1.1], 'plate', 0.06);
  // It looks ahead and up, so its bowl is seen from the bow and its ribs from the stern.
  const way: Point = [-0.78, 0.626, 0];
  const heart: Point = [x + 0.08 + way[0] * 0.56, 3.02 + way[1] * 0.56, 0];
  const along = (far: number): Point => [heart[0] + way[0] * far, heart[1] + way[1] * far, 0];
  kit.both(() => {
    kit.loft(
      [
        ring('y', 2.34, [x + 0.06, 0.5], [0.42, 0.14], 0.04),
        ring('y', 2.84, [x + 0.08, 0.58], [0.3, 0.13], 0.04),
        ring('y', 3.14, [x + 0.08, 0.58], [0.26, 0.13], 0.06),
      ],
      (part, side) => (side === 1 && !part ? 'paint' : 'plateEdge'),
    );
    kit.turned(
      [x + 0.08, 3.02, 0.44],
      [0, 0, 1],
      [
        [0, 0.11],
        [0.26, 0.11],
        [0.28, 0.06],
      ],
      'copper',
      { sides: 8 },
    );
  });
  const bowl = [
    [-0.36, 0.24],
    [-0.3, 0.5],
    [-0.14, 0.82],
    [0.08, 1.06],
    [0.15, 1.08],
  ] as const;
  kit.turned(heart, way, bowl, (part) => (part === 3 ? 'paint' : 'hullB'), { sides: 20, open: true, solid: false });
  const face = [
    [0.15, 1.08],
    [0.15, 1.02],
    [-0.02, 0.84],
    [-0.16, 0.56],
    [-0.23, 0.28],
    [-0.25, 0.02],
  ] as const;
  const rings = ['stripe', 'plate', 'paintLight', 'plate', 'gun'];
  kit.turned(heart, way, face, (part) => rings[part]!, { sides: 20, inside: true, open: true });
  kit.turned(
    along(-0.36),
    way,
    [
      [-0.34, 0.12],
      [-0.3, 0.2],
      [0, 0.24],
    ],
    'gun',
    { sides: 10 },
  );
  for (let i = 0; i < 10; i++) {
    const turn = ((i + 0.5) / 10) * 2 * Math.PI;
    const spoke = (far: number, out: number): Point => {
      const [over, rise] = [out * Math.cos(turn), out * Math.sin(turn)];
      const from = along(far);
      return [from[0] + 0.626 * rise, from[1] + 0.78 * rise, over];
    };
    kit.beam(spoke(-0.4, 0.26), spoke(-0.18, 0.84), 0.05, 'plateEdge', 0.05);
    kit.beam(spoke(-0.18, 0.84), spoke(0.1, 1.09), 0.04, 'plateEdge', 0.04);
    if (i % 3 === 0 && i < 9) kit.beam(spoke(0.12, 1.02), along(0.86), 0.035, 'coal');
  }
  kit.turned(
    along(0.72),
    way,
    [
      [0, 0.13],
      [0.06, 0.15],
      [0.2, 0.09],
      [0.24, 0.05],
    ],
    'copper',
    { sides: 10 },
  );
  kit.lamp(along(1), [0.07, 0.07, 0.07], 'litBeacon');
  // The panel arrays, leant out over the sides.
  kit.both(() => {
    const panel = (at: number, thick: number): Point[] => [
      [at, 2.02 + thick, 0.98],
      [at, 2.46 + thick * 0.6, 1.34 + thick * 0.8],
      [at, 2.46, 1.34],
      [at, 2.02, 0.98],
    ];
    for (const from of [-1.86, -1.14, -0.42]) {
      kit.loft([panel(from, 0.06), panel(from + 0.62, 0.06)], 'plateEdge');
      const lift = ([a, b, c]: Point): Point => [a, b - 0.025, c + 0.03];
      const cells = [panel(from + 0.05, 0), panel(from + 0.57, 0)].map((edge) => edge.slice(2).map(lift));
      for (let row = 0; row < 3; row++) {
        const slice = (edge: readonly Point[], share: number): Point => [
          edge[1]![0],
          edge[1]![1] + (edge[0]![1] - edge[1]![1]) * share,
          edge[1]![2] + (edge[0]![2] - edge[1]![2]) * share,
        ];
        const [low, top] = [row / 3 + 0.04, (row + 1) / 3 - 0.04];
        kit.beam(slice(cells[0]!, (low + top) / 2), slice(cells[1]!, (low + top) / 2), 0.11, 'glass', 0.02);
      }
      kit.beam([from + 0.31, 2, 0.8], [from + 0.31, 2.2, 1.14], 0.07, 'gun');
    }
  });
  // The mast.
  kit.block([0.02, 2.14, 0], [0.34, 0.3, 0.34], 'gun', 0.06);
  kit.beam([0.02, 2.2, 0], [0.12, 3.5, 0], 0.075, 'plateEdge');
  for (const [rise, wide] of [
    [2.75, 0.72],
    [3.05, 0.5],
    [3.3, 0.3],
  ] as const) {
    const lean = 0.02 + ((rise - 2.2) / 1.3) * 0.1;
    kit.beam([lean, rise, -wide / 2], [lean, rise, wide / 2], 0.035, 'coal');
    for (const end of [-1, 1])
      kit.beam([lean, rise - 0.07, (end * wide) / 2], [lean, rise + 0.12, (end * wide) / 2], 0.025, 'gun');
  }
  kit.lamp([0.125, 3.54, 0], [0.07, 0.07, 0.07], 'litBeacon');
}

/** A flag deck across the top of the command tower: swept wings lined with windows, a cabin over them and the masts. */
export function flagDeck(kit: Kit): void {
  kit.loft(
    [
      ring('y', 3.2, [1.86, 0], [0.8, 0.72], 0.14),
      ring('y', 3.44, [1.86, 0], [0.86, 0.8], 0.16),
      ring('y', 3.72, [1.86, 0], [1.3, 1.3], 0.3),
    ],
    (part) => (part ? 'plate' : 'gun'),
  );
  kit.turned(
    [1.86, 3.4, 0],
    [0, 1, 0],
    [
      [0, 0.52],
      [0.05, 0.52],
    ],
    'litCold',
    { sides: 12, open: true },
  );
  // The wings: deepest at the middle, swept aft to thin tips.
  const stations = [
    [0, 1.8, 1.7, 0.5],
    [0.62, 1.86, 1.56, 0.48],
    [1.35, 2.08, 1.12, 0.36],
    [2.02, 2.34, 0.7, 0.2],
  ] as const;
  const rib = (index: number, side: number) => {
    const [out, x, chord, thick] = stations[index]!;
    return ring('z', out * side, [x, 3.92 + out * 0.05], [chord, thick], thick * 0.34);
  };
  const wing = [3, 2, 1].map((index) => rib(index, -1));
  kit.loft([...wing, ...[0, 1, 2, 3].map((index) => rib(index, 1))], (part, side) =>
    side === 1
      ? part === 0 || part === 5
        ? 'paint'
        : 'hullA'
      : side === 5
        ? 'plate'
        : side === 3
          ? 'plateEdge'
          : 'hullB',
  );
  kit.both((side) => {
    // The bridge's own windows run along the front of each wing.
    kit.windows([0.945, 3.93, 0.04], [1.075, 3.95, 0.62], 0.17, 6, [-1, 0, 0.2]);
    kit.windows([1.075, 3.95, 0.64], [1.515, 3.99, 1.35], 0.14, 7, [-0.85, 0, 0.53]);
    kit.block([1.9, 4.2, 0.5], [1, 0.05, 0.16], 'paint', 0.01);
    kit.block([2.1, 4.17, 1.02], [0.5, 0.06, 0.34], 'vent', 0.01);
    kit.beam([1.2, 3.74, 0.42], [1.62, 3.46, 0.3], 0.1, 'plateEdge');
    kit.beam([2.5, 3.74, 0.42], [2.12, 3.46, 0.3], 0.1, 'plateEdge');
    // At each tip, a lamp housing with a fin over it.
    const pod = [
      [0, 0.05],
      [0.08, 0.13],
      [0.62, 0.14],
      [0.8, 0.08],
    ] as const;
    kit.turned([1.96, 4.02, 2.08], [1, 0, 0], pod, (part) => (part === 1 ? 'hullB' : 'plateEdge'), { sides: 8 });
    kit.lamp([1.93, 4.02, 2.08], [0.06, 0.08, 0.08], side > 0 ? 'litBeacon' : 'litPilot');
    kit.loft([ring('y', 4.12, [2.46, 2.08], [0.42, 0.05]), ring('y', 4.52, [2.62, 2.12], [0.2, 0.03])], 'stripe');
    // Whip aerials aft.
    kit.beam([2.5, 4.14, 0.62], [2.66, 4.86, 0.7], 0.03, 'coal');
  });
  // The cabin, windows all round, and its painted roof.
  const cabin = (y: number, more: number) => ring('y', y, [1.98, 0], [0.92 + more, 0.8 + more], 0.2 + more / 4);
  kit.loft(
    [cabin(4.12, 0.1), cabin(4.24, 0.02), cabin(4.42, -0.06), cabin(4.44, 0.12), cabin(4.52, 0.06)],
    (part, side) => (part === 1 ? 'plate' : part === 3 ? 'paint' : side === 1 ? 'hullA' : 'plateEdge'),
  );
  kit.windows([1.53, 4.33, -0.26], [1.53, 4.33, 0.26], 0.11, 5, [-1, 0.1, 0]);
  kit.both(() => kit.windows([1.74, 4.33, 0.4], [2.2, 4.33, 0.4], 0.11, 4, [0, 0.1, 1]));
  // The main mast, a radar bar across it, and its lamp.
  kit.block([2.14, 4.58, 0], [0.26, 0.14, 0.26], 'gun', 0.04);
  kit.beam([2.14, 4.6, 0], [2.24, 5.42, 0], 0.07, 'plateEdge');
  kit.beam([2.06, 4.96, -0.36], [2.06, 4.96, 0.36], 0.09, 'hullB', 0.12);
  kit.beam([2.02, 4.96, -0.34], [2.02, 4.96, 0.34], 0.05, 'stripe', 0.05);
  kit.beam([2.21, 5.16, -0.22], [2.21, 5.16, 0.22], 0.03, 'coal');
  kit.lamp([2.245, 5.46, 0], [0.07, 0.07, 0.07], 'litBeacon');
}
