// Search Four's trail: its number and an arrow, sprayed on the wall that faces each way on, with a light stick left
// under it. The marks get worse the deeper they go, and the last one was never finished.
import type { G } from '../render/g.ts';
import { fitting, flat, mount } from './ductMount.ts';
import { hand, squadArrow, squadMark } from './walkStamps.ts';

export type MarkState = 0 | 1 | 2;

const lime = '#c9ff9d';

/** The mark on side `side` at `at`: `state` 0 whole, 1 wiped, 2 left partway through. */
export function searchMark(g: G, at: number, side: number, state: MarkState): void {
  const z = flat(at, 1.05);
  const { sheet, bar } = fitting(g, mount(z, side));
  // The way on lies to the right of a pilot who faces the west wall, and to the left of one who faces the east.
  const on = -side;
  sheet(-0.42 * on, 1.72, 0.92, 0.92, 0.036, squadMark(state));
  if (state < 2) sheet(0.46 * on, 1.75, 0.74 * on, 0.55, 0.036, squadArrow());
  if (state === 1) sheet(0.1, 1.32, 0.23, 0.31, 0.037, hand(2));
  if (state === 2) {
    sheet(-0.86 * on, 1.02, 0.23, 0.31, 0.037, hand(0));
    // The can, where it rolled against the wall.
    bar(-0.5 * on, 0.06, 0.2, -0.26 * on, 0.06, 0.24, 0.052, '#c55f34', 8);
    bar(-0.26 * on, 0.06, 0.24, -0.21 * on, 0.06, 0.25, 0.034, '#d9ceb0', 8);
  }
  const a = -0.08 * on;
  bar(a, 0.035, 0.24, a + 0.19, 0.035, 0.29, 0.014, state === 2 ? '#7fa36a' : lime, 6);
}

/** The light stick under a mark, going out over the hours since: `charge` 1 is fresh. */
export function markLife(g: G, at: number, side: number, charge: number, t: number): void {
  if (Math.abs(g.cam.z - at) > 16) return;
  const [x, y, z] = mount(flat(at, 1.05), side)(0, 0.05, 0.27);
  const pulse = charge > 0.5 ? 1 : 0.72 + 0.28 * Math.sin(t * 2.1) * Math.sin(t * 0.7);
  g.glow(x, y, z, 0.42, lime, 0.62 * charge * pulse);
  g.glow(x, y + 0.2, z, 1.5, '#8fd07a', 0.2 * charge * pulse);
}
