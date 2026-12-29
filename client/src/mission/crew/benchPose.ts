// Keep the Commander's native clothes and both planted boot shapes. Joint
// coordinates are rig pixels, positive Z forward, Y down toward the floor.
import type { Limb, Pose, Rig, Vec } from './native.ts';
export function benchPose(rig: Rig, facing: number): Pose {
  const down = (side: -1 | 1): Limb => {
    // These frames of the walk have the full sole flat on the ground.
    const planted = rig.bones.walk[side < 0 ? 3 : 9]![facing]!.limbs[side < 0 ? 0 : 1];
    const ankle: Vec = [side * 6, 65.7, 10.5];
    const place = (point: Vec): Vec => [
      point[0] - planted.B![0] + ankle[0],
      point[1] - planted.B![1] + ankle[1],
      point[2] - planted.B![2] + ankle[2],
    ];
    return {
      side,
      palm: false,
      shoulder: [8.45 * side, 37.5, 1],
      E: [9.1 * side, 45.8, 1.8],
      P: [6.3 * side, 49.5, 8],
      hand: [5.2 * side, 50.9, 10.5],
      A: [4.05 * side, 53.4, 0],
      K: [5.75 * side, 54, 12],
      B: ankle,
      foot: planted.foot!.map(([a, b]) => [place(a), place(b)]),
    };
  };
  return {
    hip: [0, 53.4, 0],
    sh: [0, 38, 1],
    neck: [0, 34, 1],
    hp: [48 + Math.round(Math.sin((facing * Math.PI) / 4)), 29],
    limbs: [down(-1), down(1)],
  };
}
