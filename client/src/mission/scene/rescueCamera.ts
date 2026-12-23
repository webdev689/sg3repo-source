import type { Camera } from '../render/g.ts';
import { EYE_FOV } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { ease, mix, sin } from './shared.ts';

export function rescueCamera(run: Run, steady: boolean): Camera | undefined {
  const { p, rescue } = run;
  if (run.step === 'radio' && !rescue) {
    const attention = steady ? 1 : ease((run.age - 9.85) / 3.06);
    return { ...p, z: 430, yaw: mix(p.yaw, 0.19, attention), pitch: mix(p.pitch, -0.32, attention), fov: EYE_FOV };
  }
  if (run.step !== 'search' || !rescue) return;
  // The carry's lens comes in on the blast's first frame as Hale is set down.
  const age = rescue.phase === 'lower' ? 0 : rescue.age;
  if (rescue.phase === 'blast' || rescue.phase === 'lower') {
    const hit = Math.max(0, age - 0.52);
    const recoil = steady ? 0 : Math.exp(-hit * 3.55) * sin(hit * 24);
    const check = steady ? 0 : ease((age - 2.35) / 1.25);
    return {
      x: -1.4,
      y: 1.61 - 0.057 * recoil,
      z: 431.2,
      yaw: mix(0.405, -0.29, check) + 0.026 * recoil,
      pitch: mix(-0.02, -0.79, check) + 0.137 * recoil,
      fov: EYE_FOV,
    };
  }
  return;
}
