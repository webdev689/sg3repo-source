// The forebody carries the sensors. The armoured command gallery fits over the tower and its aerial.
import { type Kit, ring } from './kit.ts';

/** Two banks of protected optics. The slit between the upper and lower plates faces the bow. */
export function sensorBanks(kit: Kit): void {
  // Continue the raised centre of the forebody back to the foot of the tower. Leave the hatch clear.
  const sill = (y: number, front: number, rear: number, width: number, bevel: number) =>
    ring('y', y, [(front + rear) / 2, 0], [rear - front, width], bevel);
  kit.loft(
    [
      sill(1.57, -2.84, 1.12, 2.02, 0.37),
      sill(1.87, -2.75, 1.09, 2.23, 0.43),
      sill(1.99, -2.63, 1, 2.16, 0.4),
      sill(2.03, -2.6, 1, 2.08, 0.38),
    ],
    (part, side) => (part === 2 ? 'plateEdge' : part === 1 ? 'plate' : side === 3 ? 'paintDark' : 'hullB'),
    { ends: 'gun' },
  );
  kit.loft([sill(2, -2.46, 0.83, 1.6, 0.21), sill(2.32, -2.46, 0.83, 1.6, 0.21)], 'recess');
  kit.loft(
    [sill(2.29, -2.64, 0.9, 1.86, 0.31), sill(2.35, -2.66, 0.9, 1.86, 0.31), sill(2.46, -2.33, 0.82, 1.62, 0.33)],
    (part, side) => (part ? (side === 3 ? 'paint' : 'hullA') : 'plateEdge'),
    { ends: 'hullB' },
  );
  // A continuous raised armoured spine separates the banks. The service hatch and its latches sit behind the glass.
  kit.loft(
    [
      ring('x', -2.67, [2.16, 0], [0.36, 0.14], 0.03),
      ring('x', -2.35, [2.25, 0], [0.5, 0.22], 0.04),
      ring('x', 0.64, [2.29, 0], [0.52, 0.28], 0.04),
    ],
    'plate',
    { ends: 'paint' },
  );
  kit.both((side) => {
    kit.inlay([-2.466, 2.164, 0.346], [0, 0, 0.48], [0, -0.226, 0], 'glass');
    for (const offset of [0.17, 0.306, 0.442]) {
      kit.block([-2.48, 2.16, offset], [0.053, 0.14, 0.104], 'gun', 0.009);
      kit.inlay([-2.51, 2.18, offset], [0, 0, 0.071], [0, -0.061, 0], offset === 0.306 ? 'litIce' : 'litBlue');
    }
    // A second aperture looks across each beam. The broad shoulders protect the optics on three sides.
    kit.loft(
      [
        ring('x', -2.34, [2.04, 0.925], [0.28, 0.26], 0.054),
        ring('x', -1.92, [2.08, 1.058], [0.49, 0.47], 0.09),
        ring('x', -0.32, [2.09, 1.11], [0.58, 0.57], 0.11),
        ring('x', 0.49, [2.07, 1.065], [0.46, 0.4], 0.08),
      ],
      (part, face) => (face === 1 ? 'gun' : face === 7 && part === 0 ? 'paint' : 'hullA'),
      { ends: 'plate' },
    );
    kit.block([-1.035, 2.14, 1.36], [1.52, 0.24, 0.096], 'plate', 0.026);
    kit.inlay([-1.035, 2.14, 1.412], [1.397, 0, 0], [0, -0.149, 0], 'darkGlass');
    for (const x of [-1.57, -1.25, -0.93, -0.61]) {
      kit.inlay([x, 2.145, 1.419], [0.252, 0, 0], [0, -0.093, 0], 'glass');
      kit.inlay([x - 0.086, 2.13, 1.423], [0.045, 0, 0], [0, -0.031, 0], x === -1.57 ? 'litAmber' : 'litCold');
    }
    kit.beam([-1.81, 2.285, 1.341], [-0.25, 2.304, 1.38], 0.057, 'paint', 0.145);
    kit.block([-0.14, 2.18, 1.27], [0.21, 0.366, 0.255], 'paint', 0.035);
    kit.lamp([-0.147, 2.195, 1.401], [0.097, 0.047, 0.016], side === 1 ? 'litBeacon' : 'litPilot');
    kit.block([-1.47, 2.466, 0.458], [1.53, 0.075, 0.48], 'hullA', 0.016);
    kit.inlay([-1.49, 2.507, 0.453], [1.23, 0, 0], [0, 0, 0.297], 'vent');
    kit.block([-0.34, 2.485, 0.45], [0.605, 0.114, 0.566], 'paint', 0.026);
    kit.inlay([-0.537, 2.545, 0.45], [0.074, 0, 0], [0, 0, 0.424], 'stripe');
    kit.beam([0.05, 2.439, 0.455], [0.85, 2.54, 0.455], 0.102, 'plateEdge', 0.17);
  });
}

/** The command room wraps the existing tower. Its continuous visor faces the bow and both shoulders. */
export function commandGallery(kit: Kit): void {
  const deck = (y: number, front: number, back: number, span: number, cut: number) =>
    ring('y', y, [(front + back) / 2, 0], [back - front, span], cut);
  kit.loft(
    [
      deck(2.18, 0.67, 2.99, 1.56, 0.36),
      deck(2.55, 0.26, 3.06, 2.58, 0.47),
      deck(2.68, 0.03, 3.09, 3.08, 0.62),
      deck(2.75, 0.03, 3.09, 3.08, 0.62),
    ],
    (part, side) => (part === 2 ? 'plateEdge' : part === 1 ? 'hullA' : side === 3 ? 'paintDark' : 'hullB'),
    { ends: 'gun' },
  );
  const glass = (y: number) => deck(y, 0.121, 3.025, 2.89, 0.554);
  kit.loft([glass(2.745), glass(3.04)], 'darkGlass');
  const lamps = ['litWindow', 'litCold', 'litCold', 'litIce'];
  kit.both((side) => {
    kit.windows([0.121, 2.893, 0.037], [0.121, 2.893, 0.862], 0.205, 5, [-1, 0, 0], lamps);
    kit.windows([0.148, 2.893, 0.918], [0.65, 2.893, 1.42], 0.201, 4, [-1, 0, 1], lamps);
    kit.windows([0.698, 2.893, 1.445], [2.332, 2.893, 1.445], 0.201, 10, [0, 0, 1], lamps);
    // Solid corner posts tie both edges of the visor into the upper and lower plating.
    for (const [x, z] of [
      [0.124, 0.89],
      [0.666, 1.447],
      [1.503, 1.447],
      [2.355, 1.447],
    ] as const)
      kit.block([x, 2.89, z], [0.075, 0.333, 0.083], 'plateEdge', 0.01);
    kit.beam([1.03, 2.38, 1.128], [0.73, 2.697, 1.415], 0.136, 'plate', 0.19);
    kit.beam([2.428, 2.34, 1.105], [2.375, 2.686, 1.431], 0.123, 'plate', 0.18);
    // Aft of the windows, paired communications trunks shield the feeds from the engine deck.
    kit.loft(
      [
        ring('y', 2.24, [2.767, 0.88], [0.515, 0.56], 0.123),
        ring('y', 2.706, [2.673, 1.321], [0.68, 0.52], 0.095),
        ring('y', 3.1, [2.673, 1.321], [0.68, 0.52], 0.095),
        ring('y', 3.298, [2.727, 1.201], [0.494, 0.4], 0.066),
      ],
      (part, face) => (part === 1 && face === 1 ? 'gun' : part === 0 ? 'hullB' : 'paint'),
      { ends: 'plate' },
    );
    kit.inlay([2.672, 2.895, 1.586], [0.374, 0, 0], [0, -0.227, 0], 'vent');
    kit.lamp([2.514, 3.089, 1.583], [0.114, 0.042, 0.031], side > 0 ? 'litBeacon' : 'litPilot');
  });
  kit.loft(
    [
      deck(3.036, -0.017, 3.094, 3.155, 0.642),
      deck(3.112, -0.046, 3.105, 3.177, 0.666),
      deck(3.263, 0.166, 3.054, 2.893, 0.578),
      deck(3.32, 0.297, 2.962, 2.648, 0.528),
    ],
    (part, face) =>
      part === 0 ? 'gun' : part === 1 ? (face === 3 || face === 1 || face === 5 ? 'paint' : 'hullA') : 'plateEdge',
    { ends: 'hullB' },
  );
  // The centre cap encloses the old antenna base. Blade aerials sit on the aft edge, clear of the windows.
  kit.loft(
    [deck(3.282, 0.64, 2.93, 1.24, 0.24), deck(3.47, 1.09, 2.856, 1.075, 0.223), deck(3.532, 1.22, 2.799, 0.952, 0.19)],
    (part, face) => (part ? 'plateEdge' : face === 3 ? 'paint' : 'plate'),
    { ends: 'hullA' },
  );
  kit.inlay([2.131, 3.536, 0], [0.74, 0, 0], [0, 0, 0.611], 'vent');
  kit.both((side) => {
    kit.block([1.49, 3.33, 0.888], [1.733, 0.063, 0.362], 'plate', 0.012);
    kit.inlay([1.823, 3.364, 0.884], [0.695, 0, 0], [0, 0, 0.233], 'vent');
    kit.inlay([0.943, 3.366, 0.891], [0.4, 0, 0], [0, 0, 0.202], 'paint');
    kit.inlay([0.737, 3.367, 0.891], [0.051, 0, 0], [0, 0, 0.202], 'stripe');
    const top = side > 0 ? 3.84 : 3.988;
    kit.loft(
      [
        ring('y', 3.284, [2.486, 0.772], [0.534, 0.19], 0.039),
        ring('y', 3.447, [2.525, 0.772], [0.394, 0.153], 0.032),
        ring('y', top, [2.672, 0.772], [0.153, 0.102], 0.018),
      ],
      (part, face) => (!part ? 'gun' : face === 1 ? 'plateEdge' : 'hullA'),
      { ends: 'paint' },
    );
    kit.lamp([2.677, top + 0.013, 0.772], [0.079, 0.034, 0.057], side > 0 ? 'litBeacon' : 'litPilot');
  });
}

/** A pair of armoured lookout galleries under the command tower's cap.
 *  The forward corners carry compact optical pickups over the hull. */
export function galleries(kit: Kit): void {
  kit.both((side) => {
    kit.loft(
      [
        ring('z', 0.56, [1.92, 2.18], [1.62, 0.53], 0.11),
        ring('z', 0.94, [1.88, 2.23], [1.68, 0.53], 0.11),
        ring('z', 1.29, [1.83, 2.26], [1.36, 0.36], 0.08),
      ],
      (_n, k) => (k === 1 ? 'paint' : k === 3 ? 'plateEdge' : 'hullB'),
      { ends: 'gun' },
    );
    kit.windows([1.29, 2.29, 1.293], [2.36, 2.29, 1.293], 0.152, 9, [0, 0, 1]);
    kit.beam([1.21, 2.44, 1.27], [2.44, 2.44, 1.27], 0.065, 'stripe', 0.17);
    for (const x of [1.46, 2.27]) kit.beam([x, 1.55, 0.96], [x, 2.13, 1.21], 0.103, 'plateEdge');
    kit.turned(
      [1.31, 2.13, 1.25],
      [-1, 0, 0],
      [
        [0, 0.14],
        [0.41, 0.14],
        [0.5, 0.093],
      ],
      'plate',
      { sides: 8 },
    );
    kit.lamp([0.804, 2.13, 1.25], [0.035, 0.098, 0.098], side > 0 ? 'litBeacon' : 'litPilot');
  });
}
