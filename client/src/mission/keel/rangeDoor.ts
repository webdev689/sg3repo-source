// The port interlock in the passage already has a seal, a wall reader, a socket and collision.
// Its new fittings sit on that seal. The doorway, the invite and the guide share the same position.
import type { Piece } from './hullPieces.ts';
import type { Kit, Point } from './kit.ts';
import { glyphs } from './pixels.ts';

const socket = { x: -1.281, z: 0.16, reach: 3.24 };
export const RANGE_DOOR = {
  x: socket.x,
  y: 1.523,
  z: socket.z,
  yaw: -Math.PI / 2,
  low: 0.139,
  high: 2.977,
  // The keypad is recessed 162 mm from this plane. The surround's fore edge
  // allows the reader to be tapped obliquely as the commander approaches.
  fore: -2.174,
  aft: 1.487,
  station: socket,
} as const;

/** Light each stroke of the Keel's own lettering on a black strip, keeping the
 *  plate legible past the crew console without changing the ship's baked UVs. */
function marquee(kit: Kit) {
  const title = 'FIRING RANGE';
  const size = 0.023;
  const height = 2.455;
  const { z } = socket;
  kit.block([-1.365, height, z], [0.114, 0.355, 2.07], 'brushed', 0.024);
  kit.block([-1.313, height, z], [0.032, 0.295, 1.995], 'black');
  for (let k = 0; k < title.length; k++) {
    const code = glyphs[title[k]!]!;
    for (let j = 0; j < 7; j++) {
      const bits = parseInt(code.slice(2 * j, 2 * j + 2), 16);
      for (let i = 0; i < 5; i++) {
        if (!(bits & (16 >> i))) continue;
        const centre: Point = [-1.294, height + (3 - j) * size, z + (title.length * 3 - 1 - k * 6 - i) * size];
        kit.inlay(centre, [0, 0, -size], [0, -size, 0], 'litWhite');
      }
    }
  }
  for (const side of [-1, 1]) {
    kit.lamp([-1.299, height, z + 0.911 * side], [0.026, 0.18, 0.054], 'litAmber');
    kit.block([-1.443, 1.52, z + 1.241 * side], [0.079, 1.78, 0.114], 'rib');
    for (const y of [0.98, 1.54, 2.1])
      kit.lamp([-1.413, y, z + 1.241 * side], [0.022, 0.453, 0.036], y < 1 ? 'litAmber' : 'litBlue');
  }
}

function target(kit: Kit) {
  // Seat the sight on the original porthole, flush with the interlock socket at its foremost point.
  const at: Point = [socket.x, 1.753, socket.z];
  kit.turned(
    at,
    [-1, 0, 0],
    [
      [0.02, 0.281],
      [0.033, 0.304],
      [0.112, 0.304],
    ],
    'brushed',
    { sides: 24 },
  );
  kit.turned(
    at,
    [-1, 0, 0],
    [
      [0.014, 0.26],
      [0.023, 0.26],
    ],
    'darkGlass',
    { sides: 24 },
  );
  for (const radius of [0.11, 0.19])
    kit.hoop(
      at,
      radius,
      [
        [-0.012, -0.012],
        [-0.002, -0.012],
        [-0.002, 0.012],
        [-0.012, 0.012],
      ],
      'litAmber',
    );
  kit.turned(
    at,
    [-1, 0, 0],
    [
      [0, 0.049],
      [0.019, 0.049],
    ],
    'litWhite',
  );
  for (const side of [-1, 1]) {
    kit.lamp([at[0] - 0.009, at[1] + side * 0.209, at[2]], [0.018, 0.086, 0.021], 'litWhite');
    kit.lamp([at[0] - 0.009, at[1], at[2] + side * 0.209], [0.018, 0.021, 0.086], 'litWhite');
  }
}

export const rangeDoor: Piece = {
  name: 'Firing range interlock',
  slot: 'fixed',
  tier: 0,
  zone: 'passage',
  draw(kit) {
    marquee(kit);
    target(kit);
  },
};
