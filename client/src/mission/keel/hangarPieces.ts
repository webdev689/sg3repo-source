// What the second and third levels of the bays add to the hangar, built of `Kit`'s shapes: a loading arm over the
// starboard lift, and a rack of stores on each side wall. The lifts stand at y −4.1 and z 27.8, and the gate at z 31.4.
import type { Piece } from './hullPieces.ts';
import type { Kit, Point } from './kit.ts';
import { pressureDoors } from './pressureDoors.ts';
import { watchPieces } from './watchPieces.ts';
import { relayWall } from './relayWall.ts';
import { rangeDoor } from './rangeDoor.ts';

/** A jointed arm that hangs from the crane over the lift, folded clear of the tallest vehicle, its grab open. */
function loadingArm(kit: Kit): void {
  const [x, z] = [2.96, 29.28];
  // Its trolley, on the crane's two beams, and the turntable under it.
  kit.block([x, 2.8, z - 0.1], [2, 0.26, 1.24], 'hull', 0.08);
  for (const end of [-1, 1]) {
    kit.block([x + end * 0.86, 2.9, z - 0.1], [0.18, 0.2, 1.34], 'black', 0.03);
    kit.block([x + end * 0.5, 2.8, z - 0.735], [0.5, 0.14, 0.03], 'caution', 0);
  }
  kit.turned([x, 2.68, z], [0, -1, 0], turntable, (part) => (part === 1 ? 'edge' : 'plate'), { sides: 14 });
  kit.block([x, 2.2, z], [0.5, 0.42, 0.44], 'amber', 0.08);
  const [shoulder, elbow, wrist]: readonly Point[] = [
    [x, 2.1, z],
    [x + 1.02, 1.36, z - 0.66],
    [x + 0.04, 0.72, z - 1.42],
  ] as const;
  for (const [joint, wide] of [
    [shoulder, 0.27],
    [elbow, 0.23],
    [wrist, 0.17],
  ] as const) {
    const [jx, jy, jz] = joint;
    kit.turned(
      [jx - 0.19, jy, jz + 0.23],
      [0.64, 0, -0.77],
      [
        [0, wide],
        [0.6, wide],
      ],
      'plate',
      { sides: 12 },
    );
    kit.turned(
      [jx - 0.21, jy, jz + 0.255],
      [0.64, 0, -0.77],
      [
        [0, wide * 0.6],
        [0.66, wide * 0.6],
      ],
      'black',
      { sides: 8 },
    );
  }
  // The two links, each with a painted spine, the rams that drive them and the loom that feeds the grab.
  for (const [from, to, thick] of [
    [shoulder, elbow, 0.3],
    [elbow, wrist, 0.24],
  ] as const) {
    kit.beam(from, to, thick, 'amber', thick * 0.8);
    kit.beam(
      raised(between(from, to, 0.2), thick * 0.42),
      raised(between(from, to, 0.8), thick * 0.42),
      thick * 0.55,
      'edge',
      0.05,
    );
    kit.beam(raised(between(from, to, 0.12), -0.26), raised(between(from, to, 0.55), -0.24), 0.11, 'black');
    kit.beam(raised(between(from, to, 0.5), -0.24), raised(between(from, to, 0.86), -0.16), 0.055, 'brushed');
  }
  const loom = [
    [x - 0.2, 2.5, z],
    [x + 0.3, 2.42, z - 0.1],
    [x + 1.02, 1.74, z - 0.62],
    [x + 0.82, 1.4, z - 0.98],
    [x + 0.1, 1, z - 1.4],
  ] as const;
  for (const [index, from] of loom.slice(0, -1).entries()) kit.beam(from, loom[index + 1]!, 0.05, 'copper');
  // The grab: a swivel, a ring and four hooked fingers, a lamp over each pair.
  const [gx, , gz] = wrist;
  kit.turned(
    [gx, 0.66, gz],
    [0, -1, 0],
    [
      [0, 0.12],
      [0.2, 0.12],
      [0.22, 0.3],
      [0.34, 0.3],
      [0.38, 0.2],
    ],
    'plate',
    { sides: 12 },
  );
  kit.turned(
    [gx, 0.42, gz],
    [0, -1, 0],
    [
      [0, 0.315],
      [0.05, 0.315],
    ],
    'caution',
    { sides: 12 },
  );
  for (const [along, across] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const finger = (out: number, y: number): Point => [gx + along * out, y, gz + across * out * 0.8];
    kit.beam(finger(0.16, 0.34), finger(0.42, 0.12), 0.1, 'edge');
    kit.beam(finger(0.42, 0.14), finger(0.4, -0.12), 0.08, 'amber');
    kit.beam(finger(0.41, -0.09), finger(0.27, -0.2), 0.07, 'rubber');
  }
  for (const across of [-1, 1]) kit.lamp([gx, 0.36, gz + across * 0.31], [0.14, 0.05, 0.04], 'litAmber');
  kit.lamp([x, 2.68, z - 0.74], [0.5, 0.04, 0.04], 'litWhite');
}

const turntable = [
  [0, 0.42],
  [0.06, 0.5],
  [0.16, 0.5],
  [0.26, 0.36],
] as const;
const between = (a: Point, b: Point, share: number): Point => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
];
const raised = ([x, y, z]: Point, by: number): Point => [x, y + by, z];

/** Where the racks stand on their walls, and the height of their shelves. */
const [BACK, FRONT, NEAR, FAR, FOOT] = [7.96, 7.26, 25.56, 28.2, -4.16];
const SHELVES = [-3.42, -2.68, -1.98] as const;

/** A rack on each wall behind the crates: ordnance on its cradles to starboard, the motor pool's spares to port; and
 *  something on the crates before each. */
function stores(kit: Kit): void {
  for (const side of [1, -1] as const) {
    const at = (x: number, y: number, z: number): Point => [x * side, y, z];
    for (const z of [NEAR, (NEAR + FAR) / 2, FAR])
      for (const x of [FRONT, BACK - 0.05])
        kit.beam(at(x, FOOT, z), at(x, -1.4, z), 0.09, x === FRONT ? 'amber' : 'black');
    for (const y of SHELVES) {
      kit.block(at((FRONT + BACK) / 2, y, (NEAR + FAR) / 2), [BACK - FRONT, 0.06, FAR - NEAR + 0.08], 'grate', 0);
      kit.block(at(FRONT - 0.04, y, (NEAR + FAR) / 2), [0.05, 0.1, FAR - NEAR + 0.12], 'edge', 0.01);
    }
    kit.beam(at(BACK - 0.05, FOOT, NEAR), at(BACK - 0.05, -1.4, (NEAR + FAR) / 2), 0.04, 'brushed');
    kit.beam(at(BACK - 0.05, FOOT, FAR), at(BACK - 0.05, -1.4, (NEAR + FAR) / 2), 0.04, 'brushed');
    kit.lamp(at(FRONT + 0.05, -1.42, (NEAR + FAR) / 2), [0.06, 0.03, FAR - NEAR - 0.3], 'litWhite');
    kit.block(at(FRONT - 0.05, -1.36, (NEAR + FAR) / 2), [0.06, 0.12, 0.7], 'caution', 0);
    if (side > 0) ordnance(kit, at);
    else spares(kit, at);
  }
}

type Place = (x: number, y: number, z: number) => Point;

/** Torpedoes over rockets over boxed rounds, and a console on the crate that checks them. */
function ordnance(kit: Kit, at: Place): void {
  const torpedo = [
    [0, 0.05],
    [0.05, 0.11],
    [0.3, 0.16],
    [1.86, 0.16],
    [1.92, 0.12],
    [2.12, 0.1],
  ] as const;
  for (const x of [7.42, 7.77]) {
    kit.turned(
      at(x, SHELVES[1] + 0.25, 25.8),
      [0, 0, 1],
      torpedo,
      (part) => ['black', 'paint', 'hull', 'edge', 'black'][part]!,
      {
        sides: 10,
      },
    );
    for (const turn of [1, 3, 5, 7].map((quarter) => (quarter * Math.PI) / 4))
      kit.beam(
        at(x + 0.1 * Math.cos(turn), SHELVES[1] + 0.25 + 0.1 * Math.sin(turn), 27.72),
        at(x + 0.2 * Math.cos(turn), SHELVES[1] + 0.25 + 0.2 * Math.sin(turn), 27.86),
        0.03,
        'plate',
        0.16,
      );
  }
  for (const z of [26.2, 27.3]) kit.block(at(7.6, SHELVES[1] + 0.1, z), [0.62, 0.12, 0.1], 'rubber', 0.02);
  for (const [index, z] of [25.78, 26.1, 26.42, 27.14, 27.46, 27.78].entries())
    kit.turned(
      at(7.86, SHELVES[2] + 0.17, z),
      [-(Math.sign(at(1, 0, 0)[0]) || 1), 0, 0],
      [
        [0, 0.12],
        [0.4, 0.12],
        [0.52, 0.07],
        [0.58, 0.02],
      ],
      (part) => (part ? (index % 3 ? 'paintDark' : 'amber') : 'plate'),
      { sides: 10 },
    );
  for (const [z, long, skin] of [
    [25.98, 0.62, 'hullA'],
    [26.7, 0.62, 'hull'],
    [27.62, 0.86, 'hullA'],
  ] as const)
    chest(kit, at(7.58, SHELVES[0] + 0.21, z), long, skin);
  kit.block(at(6.3, -2.98, 27.36), [0.8, 0.52, 0.72], 'hullB', 0.06);
  kit.block(at(6.05, -2.68, 27.36), [0.3, 0.1, 0.62], 'plate', 0.03);
  kit.block(at(6.5, -2.55, 27.36), [0.08, 0.36, 0.6], 'black', 0.02);
  for (const [row, long] of [0.4, 0.28, 0.36, 0.16].entries())
    kit.lamp(at(6.455, -2.45 - row * 0.06, 27.57 - long / 2), [0.02, 0.025, long], 'litGreen');
  kit.lamp(at(5.89, -2.9, 27.2), [0.02, 0.05, 0.12], 'litAmber');
}

/** Spare wheels over drums over tool chests, and a covered engine on the crate. */
function spares(kit: Kit, at: Place): void {
  for (const [z, lean] of [
    [25.98, 0],
    [26.5, 0.02],
    [27.72, 0],
  ] as const) {
    const wheel = [
      [0, 0.18],
      [0.02, 0.29],
      [0.08, 0.34],
      [0.22, 0.34],
      [0.28, 0.29],
      [0.3, 0.18],
    ] as const;
    const out = Math.sign(at(1, 0, 0)[0]);
    kit.turned(at(7.8, SHELVES[1] + 0.37 + lean, z), [-out, 0, 0], wheel, 'rubber', { sides: 14 });
    kit.turned(
      at(7.505, SHELVES[1] + 0.37 + lean, z),
      [-out, 0, 0],
      [
        [0, 0.17],
        [0.02, 0.15],
        [0.05, 0.06],
      ],
      'brushed',
      { sides: 10 },
    );
  }
  for (const [index, z] of [25.8, 26.16, 26.52, 27.2, 27.92].entries()) {
    const skin = ['paint', 'copper', 'copper', 'hullB', 'paint'][index]!;
    const drum = [
      [0, 0.15],
      [0.14, 0.155],
      [0.16, 0.165],
      [0.18, 0.155],
      [0.4, 0.15],
      [0.42, 0.12],
    ] as const;
    kit.turned(
      at(index % 2 ? 7.64 : 7.5, SHELVES[2] + 0.03, z),
      [0, 1, 0],
      drum,
      (part) => (part === 1 || part === 2 ? 'black' : skin),
      {
        sides: 10,
      },
    );
  }
  chest(kit, at(7.58, SHELVES[0] + 0.21, 26.04), 0.74, 'paintDark');
  chest(kit, at(7.58, SHELVES[0] + 0.21, 27), 0.9, 'paintDark');
  kit.block(at(7.56, SHELVES[0] + 0.15, 27.84), [0.5, 0.24, 0.5], 'service', 0.03);
  // The engine: its block on a stand, its pipes, and the fan on its end.
  kit.block(at(6.28, -3.2, 27.36), [0.96, 0.12, 0.86], 'black', 0.03);
  kit.block(at(6.28, -2.9, 27.36), [0.62, 0.44, 0.7], 'plate', 0.09);
  kit.block(at(6.28, -2.64, 27.36), [0.34, 0.12, 0.78], 'hullB', 0.04);
  for (const z of [27.12, 27.28, 27.44, 27.6]) {
    kit.beam(at(5.94, -2.76, z), at(5.9, -3.08, z), 0.06, 'copper');
    kit.beam(at(6.12, -2.7, z), at(5.94, -2.76, z), 0.06, 'copper');
  }
  kit.turned(
    at(6.28, -2.9, 26.99),
    [0, 0, -1],
    [
      [0, 0.24],
      [0.05, 0.24],
      [0.08, 0.1],
    ],
    'brushed',
    { sides: 12 },
  );
}

/** A chest with a lid, a band of drawers and two catches, its front to the hangar. */
function chest(kit: Kit, [x, y, z]: Point, long: number, skin: string): void {
  const front = x - Math.sign(x) * 0.27;
  kit.block([x, y - 0.04, z], [0.52, 0.28, long], skin, 0.02);
  kit.block([x, y + 0.13, z], [0.54, 0.08, long + 0.02], 'edge', 0.02);
  for (const [rise, wide] of [
    [0.03, 0.72],
    [-0.08, 0.72],
  ] as const)
    kit.block([front, y + rise, z], [0.03, 0.07, long * wide], 'black', 0);
  for (const end of [-1, 1]) kit.block([front, y + 0.1, z + end * long * 0.32], [0.05, 0.1, 0.07], 'brushed', 0.01);
}

export const hangarPieces: readonly Piece[] = [
  { name: 'Loading arm', slot: 'bays', tier: 2, draw: loadingArm },
  { name: 'Stores racks', slot: 'bays', tier: 3, draw: stores },
];

/** Each lift's number follows its deck stencil, visible from the passage
 *  even with both berths empty. Hang the lamps high, above the crane. */
function liftSigns(kit: Kit) {
  for (const [x, number] of [
    [2.97, '01'],
    [-2.97, '02'],
  ] as const) {
    for (const end of [-1, 1]) {
      kit.beam([x + end * 0.52, 4.23, 20.57], [x + end * 0.69, 5.19, 20.65], 0.082, 'rib');
      kit.beam([x + end * 0.76, 3.84, 20.58], [x + end * 0.76, 4.41, 20.58], 0.125, 'amber');
    }
    kit.block([x, 4.12, 20.6], [1.51, 0.71, 0.22], 'plate', 0.065);
    kit.block([x, 4.14, 20.478], [1.25, 0.52, 0.06], 'black', 0);
    kit.inlay([x, 4.14, 20.438], [-0.625, 0, 0], [0, -0.396, 0], 'label_' + number + '_ivory');
    for (const end of [-1, 1]) kit.inlay([x + end * 0.51, 4.14, 20.438], [-0.055, 0, 0], [0, -0.279, 0], 'litAmber');
    kit.lamp([x, 3.764, 20.57], [1.26, 0.033, 0.163], 'litWhite');
  }
}

/** Every addition to the deck, in draw order. The crawl scene gathers its tiles from this same list. */
export const deckPieces: readonly Piece[] = [
  { name: 'Lift signs', zone: 'operations', slot: 'fixed', tier: 0, draw: liftSigns },
  ...hangarPieces,
  ...watchPieces,
  ...pressureDoors,
  rangeDoor,
  relayWall,
];
