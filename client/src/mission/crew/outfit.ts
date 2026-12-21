// The gun solves both wrists before the Commander can put on a sleeve.
// Read its joints in 1/64 native pixels, on the same exposure as the muzzle.
import type { Limb, Rig, Vec } from './native.ts';
import type { character } from './uniform.ts';

export type Dressing = (pose: Int16Array, dir: number, sprint: boolean) => Uint32Array;
// Palette bits 0..15 hold a head coordinate or skin index. Bits 16..18
// hold a second skin index beneath the head. Bit 20 marks replaceable cloth.
export const garment = 1 << 20;
// hip, shoulders, neck, projected head, gait, two shoulder/elbow/wrist chains.
// Traversal adds two hip/knee/ankle/boot chains and four projection parameters.
export const combatWords = 30;
export const travelWords = 54;

// The traversal boot rolls onto the ball of the foot. Sample the two ends
// of each vertical section so the Commander renderer can shade its own shoe.
function boot([x, y, z]: Vec, angle: number, side: number, running: boolean): Limb['foot'] {
  const tip = angle > 0 ? angle * 0.68 : angle;
  const out = side * (running ? 0.052 : 0.076);
  return [-3.1, -2.45, -0.5, 1.3, 3.25, 4.4, 6, 7.25, 7.85].map((station) => {
    const a = Math.min(4.4, station);
    const b = Math.max(0, station - a);
    const pitch = angle + (tip - angle) * Math.min(1, b / 1.85);
    const sole: Vec = [
      x + out * station,
      y + a * Math.sin(angle) + b * Math.sin(tip) + 3.95 * Math.cos(angle),
      z + a * Math.cos(angle) + b * Math.cos(tip) - 3.95 * Math.sin(angle),
    ];
    return [sole, [sole[0], sole[1] - Math.cos(pitch), sole[2] + Math.sin(pitch)]];
  });
}

export function dressing(rig: Rig, draw: ReturnType<typeof character>): Dressing {
  return (joints, dir, sprint) => {
    const value = (i: number) => joints[i]! / 64;
    const point = (i: number): Vec => [value(i), value(i + 1), value(i + 2)];
    const gait = value(11);
    const clip = sprint ? 'sprint' : gait >= 0 ? 'walk' : 'idle';
    const frame = Math.max(0, gait) % rig.timing[clip].frames;
    const base = rig.bones[clip][frame]![dir]!;
    const travel = joints.length === travelWords;
    const limb = (i: 0 | 1): Limb => {
      const arm = 12 + 9 * i;
      const fitted = { ...base.limbs[i], shoulder: point(arm), E: point(arm + 3), P: point(arm + 6) };
      if (!travel) return fitted;
      const leg = 30 + 10 * i;
      const B = point(leg + 6);
      return {
        ...fitted,
        A: point(leg),
        K: point(leg + 3),
        B,
        foot: boot(B, value(leg + 9), fitted.side, !!value(53)),
      };
    };
    return draw(
      clip,
      frame,
      dir,
      {
        hip: point(0),
        sh: point(3),
        neck: point(6),
        hp: [Math.round(value(9)), Math.round(value(10))],
        limbs: [limb(0), limb(1)],
      },
      false,
      travel ? { travel: { yaw: value(50), pitch: 0.14 + 0.115 * value(51), drop: value(52) } } : {},
    );
  };
}
