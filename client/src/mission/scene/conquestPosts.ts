// The working end of a mast. Each array must read in silhouette from outside the
// capture circle, above a raised flag, even when the whole field has lost power.
import { cos, sin, tau } from '../field/kit.ts';
import { coal, frame, rust, shining, siteKit, steel, trim } from '../operations/siteKit.ts';
import type { G, Point } from '../render/g.ts';

export function mastArray(g: G, at: Point, role: number, lit: boolean, broken: boolean, ink: string) {
  const { box, bar, drum, skin } = siteKit(g, ...at, 0, 8);
  const lamp = lit ? shining(parseInt(ink.slice(1), 16)) : coal;
  drum(0, 0, 0, 0.34, 0.18, frame, 8);
  drum(0, 0, 0.27, 0.38, 0.21, lamp, 8);
  if (broken) {
    bar([0, 0.35, 0], [-1.1, 0.93, 0.34], 0.1, rust);
    bar([0, 0.35, 0], [0.71, 0.32, -0.43], 0.14, frame);
    box(-0.92, 0.83, 0.3, 0.37, 0.46, 0.61, steel, 0, 0.1, -0.55);
    return;
  }
  switch (role) {
    case 0: // Two runs of landing lamps, turned up at their outer ends.
      for (const s of [-1, 1]) {
        box(0, 0.41, s * 0.29, 3.46, 0.19, 0.14, steel);
        bar([1.71 * s, 0.41, 0], [1.95 * s, 0.84, 0], 0.09, trim);
        for (let j = -2; j <= 2; j++) box(j * 0.73, 0.52, s * 0.29, 0.42, 0.13, 0.18, lamp);
      }
      break;
    case 1: // Paired artillery ranging tubes.
      box(0, 0.5, 0, 1.15, 0.5, 0.88, frame);
      for (const s of [-1, 1]) {
        bar([-0.45, 0.47, s * 0.29], [1.43, 1.61, s * 0.29], 0.16, steel, 6);
        bar([1.24, 1.5, s * 0.29], [1.37, 1.58, s * 0.29], 0.18, lamp, 6);
      }
      break;
    case 3: // A bank of command aerials above a striped transponder.
      box(0, 0.58, 0, 1.54, 0.42, 0.61, steel);
      box(0, 0.62, 0, 1.57, 0.13, 0.65, lamp);
      for (const i of [-1, 0, 1]) {
        const top = i ? 1.67 : 2.5;
        drum(i * 0.62, 0, 0.73, top, 0.055, trim, 5);
        drum(i * 0.62, 0, top, top + 0.21, 0.1, lamp, 5);
      }
      break;
    case 4:
      box(0, 1.08, 0, 0.44, 1.58, 0.44, lamp);
      box(0, 1.08, 0, 1.58, 0.43, 0.43, lamp);
      box(0, 1.08, 0, 0.43, 0.43, 1.58, lamp);
      break;
    case 5: // Concave uplink and feed horn.
      skin(0, 0, 0.33, 0.92, 0.14, 1.22, steel, trim);
      drum(0, 0, 0.33, 1.27, 0.067, coal, 6);
      drum(0, 0, 1.23, 1.49, 0.16, lamp, 6);
      for (const s of [-1, 1]) bar([s * 1.15, 0.91, 0], [0, 1.41, 0], 0.048, trim);
      break;
    case 6:
      for (const i of [-1, 0, 1]) {
        drum(i * 0.59, 0, 0.3, 1.22, 0.28, frame, 6);
        drum(i * 0.59, 0, 1.05, 1.16, 0.29, lamp, 6);
      }
      box(0, 0.29, 0, 1.88, 0.21, 0.71, trim);
      break;
    case 7: // Crossed rings of a shield emitter.
      for (let i = 0; i < 8; i++) {
        const ring = (j: number, axis: number): Point => {
          const a = (j * tau) / 8;
          return [axis ? sin(a) : 0, 1.24 + cos(a), axis ? 0 : sin(a)];
        };
        for (let axis = 0; axis < 2; axis++) bar(ring(i, axis), ring(i + 1, axis), 0.076, i % 2 ? trim : lamp);
      }
      drum(0, 0, 1.04, 1.44, 0.26, lamp, 6);
      break;
  }
}
