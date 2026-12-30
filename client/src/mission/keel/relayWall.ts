// This display clips onto the existing starboard services cabinet. Its face stays inside
// the cabinet's collision plane (x = 1.676) even with the brow and edge lights fitted.
import type { Piece } from './hullPieces.ts';
import { relaySign } from './frame.ts';

const x = 1.682,
  z = -3.57,
  y = 1.69;
const width = 1.48,
  height = (width * relaySign.h) / relaySign.w;

export const RELAY_WALL = {
  x,
  low: y - height / 2,
  high: y + height / 2,
  fore: z - width / 2,
  aft: z + width / 2,
  // Offset the approach towards the bridge to keep Crew's reach completely separate.
  station: { x: 0.5, z: -3.88, reach: 1.06 },
} as const;

export const relayWall: Piece = {
  name: 'Sol relay',
  slot: 'fixed',
  tier: 0,
  zone: 'passage',
  draw(kit) {
    kit.block([1.764, y, z], [0.133, 1.225, 1.816], 'brushed', 0.031);
    kit.block([1.709, y + 0.015, z], [0.044, 1.14, 1.72], 'black', 0.014);
    kit.block([1.696, y, z], [0.022, height + 0.05, width + 0.045], 'darkGlass');
    kit.inlay([x, y, z], [0, 0, width], [0, -height, 0], 'litSolRelay');
    for (const side of [-1, 1]) {
      const edge = z + side * 0.816;
      kit.block([1.698, y, edge], [0.031, 1.057, 0.062], 'rib');
      for (const high of [-1, 1]) {
        kit.lamp([1.681, y + high * 0.355, edge], [0.007, 0.179, 0.024], high === 1 ? 'litBlue' : 'litDim');
        kit.block([1.693, y + high * 0.498, z + side * 0.615], [0.026, 0.059, 0.274], 'tread');
      }
    }
    // An amber Sol optic in a ribbed copper collar distinguishes this cabinet
    // from Crew's recessed blue glass when sighted down the passage.
    const crown = y + 0.518;
    kit.block([1.728, crown + 0.08, z], [0.082, 0.097, 0.734], 'rubber', 0.016);
    kit.turned(
      [1.706, crown, z],
      [-1, 0, 0],
      [
        [0, 0.105],
        [0.02, 0.105],
        [0.025, 0.094],
        [0.025, 0.072],
        [0.022, 0.065],
      ],
      (ring) => (ring < 2 ? 'brushed' : 'copper'),
      { sides: 16 },
    );
    kit.inlay([1.68, crown, z], [0, 0, 0.086], [0, -0.086, 0], 'litAmber');
    kit.inlay([1.678, crown, z], [0, 0, 0.034], [0, -0.034, 0], 'litWhite');
    for (const side of [-1, 1]) {
      kit.inlay([1.684, crown, z + side * 0.253], [0, 0, 0.251], [0, -0.014, 0], 'litAmber');
      kit.inlay([1.684, crown - 0.036, z + side * 0.21], [0, 0, 0.159], [0, -0.009, 0], 'copper');
      kit.inlay([1.679, y + 0.496, z + side * 0.695], [0, 0, 0.076], [0, -0.032, 0], 'copper');
      kit.inlay([1.679, y, z + side * 0.816], [0, 0, 0.026], [0, -0.36, 0], 'copper');
      kit.inlay([1.677, y - 0.495, z + side * 0.569], [0, 0, 0.167], [0, -0.064, 0], 'grate');
    }
    kit.inlay([1.684, y - 0.492, z], [0, 0, 0.506], [0, -0.092, 0], 'keys');
    for (let i = 0; i < 4; i++)
      kit.lamp([1.683, y - 0.493, z + 0.302 + 0.036 * i], [0.009, 0.04, 0.02], i === 0 ? 'litAmber' : 'litDim');
  },
};
