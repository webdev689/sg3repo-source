// What the higher levels of the drives add: a nacelle on each side, and a ring of coils round the drive coupling.
import { type Kit, type Point, ring } from './kit.ts';

/** A long engine outboard of the main drive on each side, on a swept pylon: an intake, cooling vanes, and a bell whose
 *  petals stand apart round its fire. */
export function nacelles(kit: Kit): void {
  kit.both((side) => {
    const [y, z] = [0.1, 3.05];
    const body = (x: number, wide: number, cut: number) => ring('x', x, [y, z], [wide, wide], wide * cut);
    kit.loft(
      [
        body(4.55, 0.86, 0.3),
        body(4.72, 1, 0.3),
        body(5.2, 1.12, 0.3),
        body(6.42, 1.14, 0.3),
        body(6.72, 1.14, 0.3),
        body(6.84, 1.14, 0.3),
        body(7.5, 1.08, 0.3),
        body(7.86, 0.86, 0.3),
      ],
      (part, lies) =>
        part === 0 ? 'plateEdge' : part === 4 ? 'paint' : part === 5 ? 'stripe' : lies % 2 ? 'hullA' : 'hullB',
      { ends: 'gun' },
    );
    // The intake: a dark throat, its spinner, eight blades and a thin lit ring.
    kit.turned(
      [4.5, y, z],
      [1, 0, 0],
      [
        [0, 0.4],
        [0.02, 0.33],
      ],
      'gun',
      { sides: 16, open: true },
    );
    kit.turned(
      [4.49, y, z],
      [1, 0, 0],
      [
        [0, 0.33],
        [0.05, 0.33],
      ],
      'litBlue',
      { sides: 16, inside: true, open: true },
    );
    kit.turned(
      [4.42, y, z],
      [1, 0, 0],
      [
        [0, 0.02],
        [0.05, 0.08],
        [0.1, 0.11],
      ],
      'copper',
      { sides: 8 },
    );
    for (let i = 0; i < 8; i++) {
      const [up, over] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      kit.beam([4.52, y + up * 0.1, z + over * 0.1], [4.5, y + up * 0.33, z + over * 0.33], 0.03, 'coal', 0.09);
    }
    // The bell: a collar, ten petals, and the fire in it.
    kit.turned(
      [7.82, y, z],
      [1, 0, 0],
      [
        [0, 0.36],
        [0.05, 0.42],
        [0.18, 0.42],
        [0.24, 0.33],
      ],
      'gun',
      { sides: 14 },
    );
    for (let i = 0; i < 10; i++) {
      const [up, over] = [Math.cos((i * Math.PI) / 5), Math.sin((i * Math.PI) / 5)];
      const petal = (x: number, out: number, thick: number, wide: number) =>
        [
          [thick / 2, wide / 2],
          [-thick / 2, wide / 2],
          [-thick / 2, -wide / 2],
          [thick / 2, -wide / 2],
        ].map(([rise, along]): Point => [
          x,
          y + up * (out + rise!) - over * along!,
          z + over * (out + rise!) + up * along!,
        ]);
      kit.loft([petal(7.98, 0.34, 0.05, 0.19), petal(8.3, 0.45, 0.06, 0.26), petal(8.62, 0.42, 0.035, 0.2)], 'engine');
    }
    kit.turned(
      [8, y, z],
      [1, 0, 0],
      [
        [0, 0.3],
        [0.3, 0.41],
        [0.5, 0.39],
      ],
      'litArc',
      {
        ...{ sides: 14, inside: true, open: true },
      },
    );
    kit.turned(
      [8.02, y, z],
      [1, 0, 0],
      [
        [0, 0.3],
        [0.02, 0.01],
      ],
      'litArc',
      { sides: 14, open: true },
    );
    kit.turned(
      [8.03, y, z],
      [1, 0, 0],
      [
        [0, 0.15],
        [0.1, 0.12],
        [0.16, 0.02],
      ],
      'litIce',
      { sides: 10 },
    );
    // The pylon, a thin swept wing with a painted root, and the pipes that feed the engine behind it.
    const rib = (at: number, x: number, chord: number, thick: number, rise: number) =>
      ring('z', at, [x, y + rise], [chord, thick], thick * 0.4);
    kit.loft(
      [rib(1.3, 5.75, 1.7, 0.4, 0.1), rib(1.95, 5.85, 1.5, 0.3, 0.06), rib(2.62, 6.05, 1.25, 0.26, 0)],
      (part, lies) => (lies === 1 ? (part ? 'hullA' : 'paint') : lies === 3 ? 'plateEdge' : 'plate'),
    );
    for (const [x, rise, tile] of [
      [6.78, 0.1, 'copper'],
      [6.9, 0, 'coal'],
      [6.78, -0.1, 'copper'],
    ] as const)
      kit.beam([x - 0.1, y + rise, 1.5], [x, y + rise, 2.6], 0.06, tile);
    // The cooling vanes over and under it, thinner toward their tips, each in a painted foot.
    for (const up of [1, -1])
      for (const lean of [-0.42, 0, 0.42]) {
        const [rise, over] = [Math.cos(lean) * up, Math.sin(lean)];
        const vane = (out: number, x: number, chord: number, thick: number) =>
          [
            [-chord / 2, thick / 2],
            [chord / 2, thick / 2],
            [chord / 2, -thick / 2],
            [-chord / 2, -thick / 2],
          ].map(([along, aside]): Point => [x + along!, y + rise * out, z + over * out + aside! * (up * rise)]);
        kit.loft([vane(0.52, 5.86, 1, 0.07), vane(0.62, 5.88, 0.94, 0.07)], 'gun');
        kit.loft([vane(0.6, 5.88, 0.86, 0.03), vane(lean ? 0.9 : 1.04, 6.12, 0.56, 0.02)], 'vent', { ends: 'copper' });
      }
    // Its lamps and hatches.
    kit.windows([5.35, y + 0.02, z + 0.573], [6.1, y + 0.02, z + 0.573], 0.09, 6, [0, 0, 1], ['litCold', 'litCold']);
    kit.block([6.1, y - 0.2, z + 0.56], [0.5, 0.1, 0.04], 'recess', 0);
    kit.lamp([7.2, y, z + 0.56], [0.12, 0.06, 0.05], side > 0 ? 'litBeacon' : 'litPilot');
    kit.lamp([4.66, y + 0.46, z], [0.1, 0.05, 0.08], 'litAmber');
  });
}

/** A ring round the drive coupling: eight wound coils on a hoop, a glowing track inside it, and four braces. */
export function coilRing(kit: Kit): void {
  const [centre, radius]: [Point, number] = [[4.02, 0.13, 0], 2.36];
  const hoop = (aft: number, out: number, cut = 0.07) =>
    [
      [aft, out - cut],
      [aft - cut, out],
      [cut - aft, out],
      [-aft, out - cut],
      [-aft, cut - out],
      [cut - aft, -out],
      [aft - cut, -out],
      [aft, cut - out],
    ] as const;
  kit.hoop(
    centre,
    radius,
    hoop(0.29, 0.15),
    (part, side) =>
      side === 1 ? (part % 6 === 3 ? 'paint' : 'hullB') : side === 5 ? 'recess' : side % 2 ? 'plate' : 'plateEdge',
    { parts: 48 },
  );
  // The track the coils drive: a lit band on the inside, a rail on each side of it.
  kit.hoop(centre, radius - 0.17, hoop(0.07, 0.02, 0), 'litArc', { parts: 48 });
  for (const aft of [-0.15, 0.15])
    kit.hoop(plusX(centre, aft), radius - 0.17, hoop(0.03, 0.035, 0), 'copper', { parts: 48 });
  for (let i = 0; i < 8; i++) {
    const at = (i + 0.5) / 8;
    const wound = (half: number, aft: number, out: number, tile: string, shift = 0) =>
      kit.hoop(centre, radius, hoop(aft, out), tile, { from: at + shift - half, to: at + shift + half, parts: 3 });
    // A core in a clamp at each end, with its turns of copper between them.
    wound(0.03, 0.36, 0.22, 'coal');
    for (const turn of [-0.018, -0.009, 0, 0.009, 0.018]) wound(0.0032, 0.4, 0.26, 'copper', turn);
    for (const end of [-0.031, 0.031]) wound(0.0055, 0.44, 0.3, 'plateEdge', end);
    const [up, over] = [Math.cos(at * 2 * Math.PI), Math.sin(at * 2 * Math.PI)];
    kit.lamp([centre[0] - 0.46, centre[1] + up * radius, over * radius], [0.05, 0.1, 0.1], 'litBlue');
  }
  // The braces, from the frame before the coupling and the one behind it.
  for (const turn of [0.25, 0.75, 1.25, 1.75]) {
    const [up, over] = [Math.cos(turn * Math.PI), Math.sin(turn * Math.PI)];
    const on = (x: number, far: number): Point => [x, centre[1] + up * far, over * far];
    kit.beam(on(2.9, 1.62), on(3.86, radius - 0.12), 0.2, 'hullB', 0.12);
    kit.beam(on(4.95, 1.66), on(4.18, radius - 0.12), 0.16, 'plateEdge', 0.1);
    kit.beam(on(3.2, 1.5), on(3.92, radius - 0.3), 0.06, 'copper');
    kit.block(on(2.86, 1.6), [0.3, 0.3, 0.3], 'gun', 0.05);
    kit.block(on(4.02, radius - 0.02), [0.5, 0.42, 0.42], 'plate', 0.08);
  }
}

const plusX = ([x, y, z]: Point, more: number): Point => [x + more, y, z];

/** A stepped heat sink over each of the ship's two engines. The exposed
 *  copper manifold joins the two feet of the radiator under the slats. */
export function radiator(kit: Kit): void {
  kit.both((side) => {
    kit.loft(
      [
        ring('x', 5.04, [1.46, 1.07], [0.26, 0.56], 0.085),
        ring('x', 5.59, [1.83, 1.07], [0.51, 0.74], 0.11),
        ring('x', 7.19, [1.83, 1.07], [0.46, 0.69], 0.11),
        ring('x', 7.55, [1.6, 1.07], [0.26, 0.5], 0.09),
      ],
      (n, k) => (k === 7 ? 'vent' : n === 0 ? 'paint' : k % 2 ? 'engine' : 'plateEdge'),
    );
    kit.beam([5.45, 1.86, 1.43], [7.24, 1.86, 1.4], 0.085, 'copper');
    for (const [n, h] of [0.18, 0.33, 0.4, 0.41, 0.36, 0.27].entries()) {
      const x = 5.62 + n * 0.27;
      kit.loft(
        [ring('y', 2.04, [x, 1.07], [0.125, 0.53], 0.036), ring('y', 2.04 + h, [x + 0.13, 1.11], [0.058, 0.41], 0.024)],
        n === 0 || n === 5 ? 'paint' : 'vent',
        { ends: 'brass' },
      );
    }
    kit.lamp([7.29, 1.879, 1.408], [0.14, 0.075, 0.096], side > 0 ? 'litBeacon' : 'litPilot');
  });
}
