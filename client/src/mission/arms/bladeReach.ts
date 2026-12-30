// Each first-person drawing is a 192 by 108 crop. Keep the ready grip pinned to the corner.
// The clock picks one drawing, so a held pose cannot zoom when a cut is queued or released.
import type { BladeState } from '../../platform/armory.ts';
import type { Edges } from '../scene/screen.ts';

type Screen = Pick<Edges, 'w' | 'h'>;
type Target = readonly [x: number, y: number];
const READY = 3.5;

export const striking = (key: number) => (key >= 4 && key <= 29) || (key >= 52 && key <= 92);

// These are the lit cutting-edge texels at the first held impact. During a lunge the
// advancing point stays on the sight. The plunge continues down past the contact.
export const contact: Partial<Record<number, Target>> = {
  6: [71, 66],
  15: [101, 56],
  24: [88, 60],
  55: [64, 64],
  65: [89, 44],
  77: [96, 54],
  78: [94, 53],
  79: [93, 50],
  87: [101, 77],
  88: [104, 77],
  89: [104, 76],
  90: [105, 70],
};

// Both the flash and the drawing use the same contact location. The sweep meets its
// target nine texels below the eye. The point of a thrust meets it at the eye.
const reach = (h: number) => Math.min(READY, 3 + Math.max(0, h - 432) / 576);
function target(edge: Screen, thrust: boolean): Target {
  return [Math.round(edge.w / 2), Math.round(edge.h / 2 + (thrust ? 0 : 9 * reach(edge.h)))];
}

export const bladeImpact = (edge: Screen, action: BladeState['action']) => target(edge, action === 'sprint');

// Leave the wind-ups and follow-throughs at the edge the hand travels through.
// Hand-offs use the same side of the frame as the opening of the next cut.
function dock(key: number): Target {
  if (key === 7) return [0.21, 1];
  if ((key >= 8 && key <= 14) || key === 18 || key === 56) return [0, 1];
  if (key >= 25 && key <= 27) return [0.26, 1];
  if (key === 59) return [0.4, 1];
  if (key === 60) return [0.38, 0.56];
  if (key >= 61 && key <= 64) return [0.32, 0];
  if (key >= 66 && key <= 70) return [0.53, 1];
  if (key === 58 || key === 83) return [0.6, 1];
  if (key >= 84 && key <= 86) return [1, 0];
  return [1, 1];
}

export function bladeView(edge: Screen, key: number, bladeContact?: Target) {
  if (!striking(key) || key === 11 || key === 28 || key === 72 || key === 81 || key === 92) {
    const width = 192 * READY,
      height = 108 * READY;
    return { x: edge.w - width, y: edge.h - height, width, height };
  }
  const wind =
    key === 4 || key === 5 || key === 53 || key === 54 || key === 59 || key === 71 || key === 73 || key === 82;
  const unit = Math.min(READY, reach(edge.h) + (wind ? 0.25 : 0));
  const width = Math.round(192 * unit);
  const height = Math.round(108 * unit);
  const aim = bladeContact ?? contact[key];
  if (aim) {
    const [cx, cy] = target(edge, key >= 77 && key <= 79);
    const x = cx - Math.round(((aim[0] + 0.5) * width) / 192);
    const y = cy - Math.round(((aim[1] + 0.5) * height) / 108);
    return { x, y, width, height };
  }
  const [u, v] = dock(key);
  return { x: Math.round((edge.w - width) * u), y: Math.round((edge.h - height) * v), width, height };
}
