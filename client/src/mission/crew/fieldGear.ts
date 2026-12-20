// The item in the throwing hand stays in front of the dressed sprite until release.
import type { FieldFrame } from './fieldPose.ts';
import type { Pose } from './native.ts';
import { draw, type Pen } from './pen.ts';

const black = '#080d15',
  shade = '#19202c',
  steel = '#394655',
  edge = '#768696',
  shine = '#b1bfbd';

export function fieldGear(pen: Pen, f: FieldFrame, body: Pose) {
  if (f.cast && f.throwTime < 0) {
    const [r] = draw(pen);
    const [a, b, c] = body.limbs[0].hand;
    const x = Math.round(2 * (48 - a)),
      y = Math.round(2 * (b - 0.175 * c)) - 4;
    r(black, x - 4, y - 4, 9, 10);
    r(black, x - 2, y - 6, 6, 3);
    r(steel, x - 3, y - 3, 7, 8);
    r(edge, x - 2, y - 3, 2, 7);
    r(shade, x - 3, y + 2, 7);
    r(f.cast === 'frag' ? '#e88845' : '#84fbef', x - 3, y - 1, 7, 2);
    r(shine, x - 2, y - 5, 4);
  }
}
