import type { Camera } from '../render/g.ts';
import type { Run } from '../run.ts';
import {
  bay,
  bayCarry,
  liftSeconds,
  lowerSeconds,
  releaseWeight,
  takeWeight,
  type CarryAction,
  type Point,
} from '../recovery.ts';
import { angle, ease, mix, sin } from './shared.ts';

export function rescueCamera(run: Run, steady: boolean): Camera | undefined {
  const { p, rescue } = run;
  if (run.step === 'radio' && !rescue) {
    const attention = steady ? 1 : ease((run.age - 9.85) / 3.06);
    return { ...p, z: 430, yaw: mix(p.yaw, 0.19, attention), pitch: mix(p.pitch, -0.32, attention), fov: 1.04 };
  }
  if (run.step !== 'search' || !rescue) return;
  const { phase, age } = rescue;
  const carry = bayCarry(run);
  if (carry) return carryCamera(p, carry, phase === 'lift' ? bay.fallen : bay.safe, steady);
  if (phase === 'blast') {
    const hit = Math.max(0, age - 0.52);
    const recoil = steady ? 0 : Math.exp(-hit * 3.55) * sin(hit * 24);
    const check = steady ? 0 : ease((age - 2.35) / 1.25);
    return {
      x: -1.4,
      y: 1.61 - 0.057 * recoil,
      z: 431.2,
      yaw: mix(0.405, -0.29, check) + 0.026 * recoil,
      pitch: mix(-0.02, -0.79, check) + 0.137 * recoil,
      fov: 1.04,
    };
  }
  return;
}

// Sample around the pickup or landing point at the local floor height.
export function carryCamera(p: Camera, { phase, age }: CarryAction, anchor: Point, steady: boolean, floor = 0): Camera {
  if (phase === 'carry') return { ...p, fov: 1.04 };
  const lower = phase === 'lower';
  const contact = lower ? releaseWeight : takeWeight;
  const duration = lower ? lowerSeconds : liftSeconds;
  const lean = ease(age / contact) * (1 - ease((age - contact) / (duration - contact)));
  const back = lower ? ease((age - contact) / (duration - contact)) : 0;
  const yaw = p.yaw + angle(0.405 - p.yaw) * back;
  // Keep the whole prone figure in view at contact. The eye stops a little
  // above the wrists, with the same downward sightline on both decks.
  // The arms bring the passenger up to the lens as the carrier stands.
  return {
    x: mix(p.x, anchor.x + (lower ? 0.22 : 0), lean),
    y: mix(p.y, floor + (steady ? 1.29 : 1.08), lean),
    z: mix(p.z, anchor.z + 0.91, lean),
    yaw: yaw + angle((lower ? -0.24 : 0) - yaw) * lean,
    pitch: mix(mix(p.pitch, -0.02, back), steady ? -0.77 : -0.57, lean),
    fov: 1.04,
  };
}
