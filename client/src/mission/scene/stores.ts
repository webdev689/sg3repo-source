// Flush drawer indicators on physical furniture. Empty bags and trays have open clasps and a hollow
// centre, so a player can tell them apart without relying on the colour of the stock light.
import type { FoundThing } from '../../rules/operation.ts';
import { sealed, travel } from '../operations/searchMotion.ts';
import { furniture } from '../operations/interiors.ts';
import { atDoor } from '../operations/searchPlaces.ts';
import {
  woven,
  moulded,
  shining,
  bone,
  coal,
  frame,
  signal,
  steel,
  trim,
  yellow,
  type Raw,
} from '../operations/siteKit.ts';
import type { G } from '../render/g.ts';

type Store = Pick<FoundThing, 'x' | 'z' | 'yaw' | 'container' | 'taken' | 'cache' | 'seals' | 'searched' | 'target'>;
type Finish = {
  readonly ink?: string | undefined;
  readonly weapon?: boolean;
  readonly scale?: number;
  readonly pixels?: number;
};

export function drawStore(g: G, find: Store, y: number, live: boolean, held = 0, inspecting = false, finish?: Finish) {
  const { x, z, yaw = 0, container, taken } = find;
  if (!container) return;
  // The long gun case uses the same hinge and latches as the storage crate.
  // Narrow the whole cross-section together so its lid still rotates around the seam.
  const scale = finish?.scale ?? 1;
  const cross = finish?.weapon ? scale * 0.61 : scale;
  const patch = finish?.ink ? shining(parseInt(finish.ink.slice(1), 16)) : undefined;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const box: Raw['box'] = (u, v, w, wide, high, deep, ink, spin = 0, pitch = 0) =>
    g.box(
      x + u * scale * c + w * cross * s,
      y + v * cross,
      z - u * scale * s + w * cross * c,
      wide * scale,
      high * cross,
      deep * cross,
      ink,
      yaw + spin,
      pitch,
    );
  const open = travel(find, held, inspecting);
  const lamp = live && find.cache && container === 'desk' ? -0.46 : 0;
  const lift = (radius: number, angle: number, rise: number, base: number) => {
    const a = open * angle,
      ca = Math.cos(a),
      sa = Math.sin(a);
    const lid: Raw['box'] = (u, v, w, b, h, d, ink) => {
      const dv = v - rise,
        dw = w - base + radius;
      box(u, rise + dv * ca + dw * sa, base - radius + dw * ca - dv * sa, b, h, d, ink, 0, -a);
    };
    return lid;
  };
  const range = Math.hypot(x - g.cam.x, z - g.cam.z);
  const distant = finish?.pixels !== undefined ? finish.pixels < 22 : !!finish && range > 32;
  const empty = taken !== null,
    near = finish?.pixels !== undefined ? finish.pixels > 49 : range < 14;
  let high: number, depth: number;
  if (container === 'crate') {
    box(0, 0.095, 0, 1.18, 0.22, 0.75, moulded(0x4b5d64));
    if (!distant) box(0, 0.21, 0, 1.12, 0.02, 0.66, moulded(coal));
    for (const end of [-1, 1]) {
      box(end * 0.57, 0.25, 0, 0.08, 0.1, 0.78, frame);
      box(0, 0.25, end * 0.355, 1.06, 0.1, 0.07, frame);
      if (distant) continue;
      box(end * 0.49, 0.145, 0, 0.092, 0.34, 0.8, trim);
      box(end * 0.25, 0.21 - open * 0.12, 0.4, 0.13, 0.22 - open * 0.13, 0.045, bone);
      if (near) {
        box(end * 0.25, 0.22 - open * 0.12, 0.417, 0.08, 0.036, 0.02, frame);
        box(end * 0.31, 0.285, -0.38, 0.19, 0.065, 0.057, trim);
        if (empty) box(end * 0.16, 0.243, 0, 0.019, 0.05, 0.63, steel);
      }
    }
    const lid = lift(0.32, 1.82, 0.294, 0);
    lid(0, 0.294, 0, 1.06, 0.031, 0.64, steel);
    if (finish?.weapon) {
      for (const side of [-1, 1]) {
        lid(0.43 * side, 0.315, 0, 0.061, 0.029, 0.62, patch ?? bone);
        if (!distant) box(0.1 * side, 0.136, 0.426, 0.031, 0.043, 0.13, frame);
        if (near) {
          lid(0.48 * side, 0.316, 0, 0.013, 0.024, 0.59, bone);
          box(0.49 * side, 0.18, -0.406, 0.055, 0.072, 0.03, moulded(frame));
        }
      }
      if (!distant) box(0, 0.136, 0.5, 0.227, 0.057, 0.044, moulded(coal));
      if (near) for (let i = -2; i <= 2; i++) lid(0.13 * i, 0.322, -0.165, 0.093, 0.04, 0.18, moulded(frame));
    }
    if (near) {
      lid(0, 0.312, 0, 0.38, 0.014, 0.16, coal);
      if (open > 0.08) {
        lid(0, 0.27, 0, 0.94, 0.019, 0.5, frame);
        if (!empty)
          for (const end of [-1, 1]) box(end * 0.21, 0.252, 0.025, 0.34, 0.06, 0.37, end === 1 ? bone : steel);
      }
      for (const end of [-1, 1]) {
        lid(end * 0.36, 0.31, 0, 0.063, 0.019, 0.6, frame);
        lid(end * 0.36, 0.321, 0.18, 0.048, 0.01, 0.12, yellow);
      }
    }
    high = 0.225;
    depth = 0.395;
  } else if (container === 'satchel' || !live) {
    box(0, 0.096, 0, 0.65, 0.2, 0.43, woven(0x656549));
    const flap = lift(0.17, 2.26, 0.235, -0.02);
    high = 0.132;
    depth = 0.255;
    if (!distant) {
      box(0, 0.19, 0, 0.55, 0.04, 0.34, coal);
      if (!empty && open > 0.05) box(0, 0.214, 0.022, 0.32, 0.043, 0.27, bone);
    }
    flap(0, 0.245, -0.02, 0.54, 0.09, 0.34, woven(0x8b8966));
    if (patch) flap(0, 0.296, -0.02, 0.17, 0.014, 0.061, patch);
    if (!distant)
      for (const end of [-1, 1]) {
        box(end * 0.18, 0.1, 0, 0.065, 0.2, 0.45, woven(frame));
        flap(end * 0.18, 0.25, -0.02, 0.065, 0.109, 0.378, woven(frame));
        box(end * 0.18, 0.155 - open * 0.085, 0.23, 0.086, 0.056, 0.03, trim);
        if (near) {
          box(end * 0.315, 0.108, 0, 0.073, 0.155, 0.29, woven(0x555740));
          box(end * 0.317, 0.177, 0, 0.079, 0.039, 0.307, woven(0x797858));
          box(end * 0.18, 0.155 - open * 0.085, 0.247, 0.049, 0.024, 0.009, coal);
          flap(end * 0.18, 0.304, 0.068, 0.078, 0.01, 0.039, trim);
        }
      }
    if (near) {
      box(0, 0.11, 0.22, 0.25, 0.14, 0.05, moulded(frame));
      box(0, 0.11, 0.245, 0.17, 0.08, 0.01, bone);
      if (empty) box(0, 0.27, -0.19, 0.51, 0.063, 0.082, woven(0x8b8966));
    }
  } else {
    // Live fronts swing below a fixed header. The two vault bars stay visible
    // after another soldier collects a seal, even before this owner searches.
    high = furniture[container][1] - (find.cache && container !== 'desk' ? 0.09 : 0.19);
    // The desk has no header. Set the lamp into its fixed left panel,
    // clear of the top drawer throughout the stroke.
    depth = (find.cache ? (container === 'desk' ? 0.41 : 0.43) : 0.5) - atDoor;
    box(lamp, high, depth, 0.44, 0.15, 0.08, coal);
    if (sealed(find)) {
      for (const side of [-1, 1]) {
        const got = ((find.seals ?? 0) & (side === 1 ? 2 : 1)) !== 0;
        box(side * 0.106, high, depth + 0.052, 0.112, got ? 0.04 : 0.083, 0.033, got ? signal : yellow);
      }
      g.glow(x + s * (depth + 0.09), y + high, z + c * (depth + 0.09), 0.31, '#ffc96c', 0.45);
      return;
    }
    if (empty) {
      for (const end of [-1, 1]) box(lamp + end * 0.112, high, depth + 0.052, 0.045, 0.047, 0.034, trim);
    } else if (find.searched) {
      // Leave the latch out and both ends lit while there is still something to recover.
      box(lamp, high, depth + 0.076, 0.075, 0.086, 0.078, steel);
      for (const end of [-1, 1]) box(lamp + end * 0.101, high, depth + 0.052, 0.077, 0.053, 0.034, yellow);
    } else box(lamp, high, depth + 0.052, 0.28, 0.053, 0.034, signal);
  }
  if (empty) return;
  // The light stays on the fixed lip while the lid is moving.
  const portable = container === 'crate' || container === 'satchel' || !live;
  if (portable) box(0, high, depth, 0.194, 0.043, 0.024, patch ?? (find.searched ? yellow : signal));
  if (find.target)
    for (const side of [-1, 1])
      box(
        lamp + side * (portable ? 0.117 : 0.176),
        high,
        depth + (portable ? 0 : 0.052),
        0.025,
        portable ? 0.063 : 0.1,
        0.034,
        bone,
      );
  const face = live ? (depth + (portable ? 0.035 : 0.084)) * cross : 0;
  g.glow(
    x + lamp * c + s * face,
    y + (high + 0.05) * cross,
    z - lamp * s + c * face,
    portable ? 0.52 * scale : 0.34,
    finish?.ink ?? (find.searched ? '#ffc96c' : '#92f7d6'),
    0.54,
  );
}
