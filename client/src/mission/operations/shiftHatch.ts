// The two leaves part under the marked source. The first emerging actor
// retains the fixed origin of the track until its last piston is seated.
import type { G } from '../render/g.ts';

export function serviceHatch(g: G, x: number, y: number, z: number, fraction: number, held = false) {
  const f = held ? 0 : Math.min(1, Math.max(0, fraction));
  const travel = f * f * (3 - 2 * f);
  const rim = held ? '#84e1db' : '#e9a261';
  const iron = '#4c5962';
  const slot = '#10161d';
  const gap = travel * 0.52;
  g.box(x, y + 0.014, z, 1.38, 0.026, 1.27, slot);
  g.box(x, y + 0.031, z, 0.19 + 0.79 * travel, 0.014, 0.88, held ? '#234a58' : '#512032');
  for (const side of [-1, 1]) {
    const u = x + side * (0.296 + 0.5 * gap);
    // Each leaf slides under its outer shroud. Keep the actuator and
    // throat inside the same footprint even at full travel.
    g.box(u, y + 0.052, z, 0.57 - gap, 0.023, 1.1, iron);
    g.box(x + side * (0.027 + gap), y + 0.077, z, 0.039, 0.025, 1.08, rim);
    g.box(x + side * 0.64, y + 0.079, z, 0.13, 0.104, 1.23, '#313f49');
    for (const end of [-1, 1]) {
      g.box(x + side * 0.342, y + 0.09, z + end * 0.596, 0.69, 0.073, 0.082, iron);
      g.box(x + side * 0.636, y + 0.154, z + end * 0.45, 0.078, 0.052, 0.12, rim);
      g.box(x + side * (0.27 + 0.5 * gap), y + 0.049, z + end * 0.375, 0.49 - gap * 0.87, 0.014, 0.05, '#7a4539');
    }
    for (let i = -2; i <= 2; i++) {
      const v = z + 0.193 * i;
      g.box(u, y + 0.073, v, 0.45 - 0.81 * gap, 0.018, 0.062, slot);
      g.box(u, y + 0.082, v + 0.03, 0.45 - 0.81 * gap, 0.017, 0.014, '#81919b');
    }
    if (travel > 0.05) g.glow(x + 0.48 * side * gap, y + 0.09, z, 0.66, '#dc592e', 0.16 + 0.24 * travel);
  }
}
