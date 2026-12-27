// The Inferno and the Vortex in the air and on the ground: turned round their spine from a few bands of steel, spun as
// a frag is, each with its own light.
import type { Grenade } from '../../../../shared/crew/supplies.ts';
import type { G, Point } from '../render/g.ts';
import { type Frag, spun } from './frag.ts';

/** A height up the spine, the girth there, and the colour from there to the next. */
type Band = readonly [y: number, r: number, colour: string];
const INFERNO: readonly Band[] = [
  [-0.049, 0.024, '#5c1c12'],
  [-0.044, 0.034, '#a94429'],
  [-0.034, 0.034, '#ff9526'],
  [-0.012, 0.03, '#ffe28a'],
  [0.01, 0.034, '#a94429'],
  [0.018, 0.034, '#ffbf4a'],
  [0.026, 0.028, '#737983'],
  [0.036, 0.016, '#989ea6'],
  [0.058, 0.014, '#555a63'],
  [0.062, 0, ''],
];
const VORTEX: readonly Band[] = [
  [-0.044, 0.012, '#2e2540'],
  [-0.034, 0.028, '#4c4366'],
  [-0.014, 0.037, '#9b95a8'],
  [-0.009, 0.026, '#f2dcff'],
  [0.009, 0.037, '#9b95a8'],
  [0.014, 0.036, '#6d6289'],
  [0.034, 0.026, '#4c4366'],
  [0.043, 0.014, '#989ea6'],
  [0.06, 0.013, '#737983'],
  [0.064, 0, ''],
];
const SIDES = 9;
/** Twice life size: at life size neither is more than a few pixels past ten metres, as the frag is drawn too. */
const SCALE = 1.7;

export function grenadeWorld(g: G, f: Frag & { kind?: Grenade }, steady: boolean) {
  const world = spun(f);
  const bands = f.kind === 'inferno' ? INFERNO : VORTEX;
  const at = ([y, r]: Band, i: number): Point => {
    const a = (i / SIDES) * 2 * Math.PI;
    return world([Math.cos(a) * r * SCALE, y * SCALE, Math.sin(a) * r * SCALE]);
  };
  for (const [n, band] of bands.slice(0, -1).entries())
    for (let i = 0; i < SIDES; i++) {
      const next = bands[n + 1]!;
      g.quad(at(band, i), at(band, i + 1), at(next, i + 1), at(next, i), band[2]);
    }
  const pulse = steady ? 0.5 : 0.45 + 0.2 * Math.sin(f.age * 26);
  g.glow(f.x, f.y, f.z, 0.34, f.kind === 'inferno' ? '#ff7a1c' : '#b264f6', pulse);
}
