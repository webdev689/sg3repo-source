// Flush drawer indicators on physical furniture. Empty bags and trays have open clasps and a hollow
// centre, so a player can tell them apart without relying on the colour of the stock light.
import type { FoundThing } from '../../rules/operation.ts';
import { furniture } from '../operations/interiors.ts';
import { atDoor } from '../operations/searchPlaces.ts';
import { woven, moulded, bone, coal, frame, signal, steel, trim, yellow, type Raw } from '../operations/siteKit.ts';
import type { G } from '../render/g.ts';

export function drawStore(g: G, find: FoundThing, y: number, live: boolean) {
  const { x, z, yaw = 0, container, taken } = find;
  if (!container) return;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const box: Raw['box'] = (u, v, w, wide, high, deep, ink) =>
    g.box(x + u * c + w * s, y + v, z - u * s + w * c, wide, high, deep, ink, yaw);
  const empty = taken !== null,
    near = Math.hypot(x - g.cam.x, z - g.cam.z) < 14;
  let high = 0.3,
    depth = 0;
  if (container === 'crate') {
    box(0, 0.095, 0, 1.18, 0.22, 0.75, moulded(0x4b5d64));
    box(0, 0.21, 0, 1.12, 0.02, 0.66, moulded(coal));
    for (const end of [-1, 1]) {
      box(end * 0.57, 0.25, 0, 0.08, 0.1, 0.78, frame);
      box(0, 0.25, end * 0.355, 1.06, 0.1, 0.07, frame);
      box(end * 0.49, 0.145, 0, 0.092, 0.34, 0.8, trim);
      box(end * 0.25, empty ? 0.09 : 0.21, 0.4, 0.13, empty ? 0.09 : 0.22, 0.045, bone);
      if (near) {
        box(end * 0.25, empty ? 0.1 : 0.22, 0.417, 0.08, 0.036, 0.02, frame);
        box(end * 0.31, 0.285, -0.38, 0.19, 0.065, 0.057, trim);
        if (empty) box(end * 0.16, 0.243, 0, 0.019, 0.05, 0.63, steel);
      }
    }
    if (!empty) {
      box(0, 0.294, 0, 1.06, 0.031, 0.64, steel);
      if (near) {
        box(0, 0.312, 0, 0.38, 0.014, 0.16, coal);
        for (const end of [-1, 1]) {
          box(end * 0.36, 0.31, 0, 0.063, 0.019, 0.6, frame);
          box(end * 0.36, 0.321, 0.18, 0.048, 0.01, 0.12, yellow);
        }
      }
    }
    high = 0.319;
  } else if (container === 'satchel' || !live) {
    box(0, 0.096, 0, 0.65, 0.2, 0.43, woven(0x656549));
    box(0, 0.23, -0.02, 0.54, 0.12, 0.34, empty ? coal : woven(0x8b8966));
    for (const end of [-1, 1]) {
      box(end * 0.18, 0.15, 0, 0.065, 0.31, 0.45, woven(frame));
      box(end * 0.18, empty ? 0.07 : 0.155, 0.23, 0.086, 0.056, 0.03, trim);
      if (near) box(end * 0.29, 0.146, 0, 0.065, 0.16, 0.31, woven(0x555740));
    }
    if (near) {
      box(0, 0.11, 0.22, 0.25, 0.14, 0.05, moulded(frame));
      box(0, 0.11, 0.245, 0.17, 0.08, 0.01, bone);
      if (empty) box(0, 0.27, -0.19, 0.51, 0.063, 0.082, woven(0x8b8966));
    }
  } else {
    high = furniture[container][1] - 0.19;
    depth = 0.5 - atDoor;
    box(0, high, depth, 0.44, 0.15, 0.08, coal);
    if (empty) {
      for (const end of [-1, 1]) box(end * 0.112, high, depth + 0.052, 0.045, 0.047, 0.034, trim);
    } else if (find.searched) {
      // Leave the latch out and both ends lit while there is still something to recover.
      box(0, high, depth + 0.076, 0.075, 0.086, 0.078, steel);
      for (const end of [-1, 1]) box(end * 0.101, high, depth + 0.052, 0.077, 0.053, 0.034, yellow);
    } else box(0, high, depth + 0.052, 0.28, 0.053, 0.034, signal);
  }
  if (empty) return;
  if (!depth) box(0, high + 0.016, 0, 0.26, 0.028, 0.08, signal);
  // Brackets follow the same reachable target as the hold prompt, with no additional overlay or animation.
  if (find.target)
    for (const side of [-1, 1])
      box(
        side * 0.176,
        high + (depth ? 0 : 0.016),
        depth ? depth + 0.052 : 0,
        0.025,
        depth ? 0.1 : 0.03,
        depth ? 0.034 : 0.14,
        bone,
      );
  const face = depth ? depth + 0.084 : 0;
  g.glow(x + s * face, y + high + 0.05, z + c * face, depth ? 0.34 : 0.52, find.searched ? '#ffc96c' : '#92f7d6', 0.54);
}
