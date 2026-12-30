// The Hollow Orbit v3.3.1, hostiles/anatomy.cjs. The Vault's 82 samples
// release the two wrists in sequence, then settle on Expedition idle zero.
// All offsets act on the guardian's joints, in the rig's native units.
import { ease, pi, sin } from '../scene/shared.ts';
import type { V } from './guardianSculpt.ts';

export function awakening(t: number) {
  const sec = (t * 81) / 20;
  const ramp = (a: number, b: number) => ease((sec - a) / (b - a));
  const surge = (a: number, b: number, c: number, d = b) => ramp(a, b) * (1 - ramp(d, c));
  const curl = 1 - ramp(0.82, 1.55),
    flinch = surge(0.39, 0.51, 0.76),
    inhale = surge(0.57, 0.94, 1.32),
    flare = surge(1.07, 1.64, 2.87, 1.88),
    clang = surge(2.46, 2.73, 3.04),
    snarl = surge(1.02, 1.34, 2.62, 1.97),
    rebound = surge(2.74, 2.95, 3.44),
    tremble = flare * (sin(25 * sec) + 0.5 * sin(15 * sec)),
    cycle = ((sec - 4.05) * 2 * pi) / 2.2;
  return {
    cycle,
    breath: 0.16 + 0.84 * ramp(2.64, 3.9),
    heave: 0.64 * sin(cycle) - 3.2 * curl - 2.72 * flinch + 1.35 * flare + 0.44 * tremble,
    roll: -0.026 * curl + 0.069 * flinch + 0.028 * inhale + 0.028 * flare - 0.035 * clang,
    pitch: 0.314 * curl + 0.084 * inhale - 0.09 * flare + 0.14 * clang,
    y: -27.3 * curl + 2.86 * flinch - 3 * inhale + 5.87 * flare + 1.06 * tremble - 6.35 * clang + 1.84 * rebound,
    z: 4 * curl - 3 * flare + 5 * clang,
    drop: 3.7 * curl - 4.4 * flinch - 8.9 * snarl - 0.82 * tremble + 2.7 * clang,
    nod: -0.11 * curl + 0.78 * snarl,
    yaw: 1.6 * sin(cycle) - 2.2 * curl + 4.12 * flinch + 3.43 * inhale + 1.2 * tremble + 4 * rebound,
    jaw: 0.85 * snarl + 0.13 * tremble - 0.11 * curl + 0.24 * flinch + 0.15 * rebound,
    hand(s: number) {
      const delay = s < 0 ? 0 : 0.105;
      const fan = surge(1.05 + delay, 1.67 + delay, 2.74 - delay, 2.06 - delay);
      const drag = 1 - ramp(0.5 + delay, 0.99 + delay);
      return {
        opening: 0.7 * fan,
        place(elbow: V, wrist: V) {
          elbow[0] += s * (-12 * curl + 1.54 * fan + 1.35 * flinch);
          elbow[1] += -19 * curl + 7 * fan - 7 * clang + 1.84 * tremble;
          elbow[2] += 6 * curl + 11 * fan;
          wrist[0] += s * (-34 * drag + 11 * fan + 1.72 * flinch + 1.35 * tremble);
          wrist[1] += 3.3 * flinch * (s < 0 ? 1 : 0.21) + 1.7 * tremble;
          wrist[2] += 16 * drag - 4 * fan;
        },
      };
    },
    brace(knee: V, s: number) {
      knee[0] += s * (8 * curl + 2.3 * clang - 1.8 * flare);
      knee[1] += -9 * curl + 1.34 * flare - 4.56 * clang;
      knee[2] += 6 * curl + 3 * clang;
    },
  };
}
