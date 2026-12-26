// Joint masks in the original, unmirrored Husk v3 and Skitterling v2 death cels.
// The actors already shed their limbs on these tracks. Keep each pose and follow
// its moving joint so a sword can carry the same piece clear at the instant of contact.
import type { BladeCut } from '../../rules/enemies.ts';
import type { Resident } from './lattice.ts';

const progress = (tick: number, start: number, end: number) => Math.max(0, Math.min(1, (tick - start) / (end - start)));

function joint(kind: Resident, motion: number, tick: number) {
  if (kind === 'skitter') {
    // Rupture and fracture peel the two shell plates apart; sever casts a hind leg.
    const seam = motion === 2 ? 85 + 8 * progress(tick, 3, 10) : 80;
    return (x: number, y: number) => x >= seam + Math.round((y - 34) * 0.27) + edge(y);
  }
  switch (motion) {
    case 0: {
      // Cleave. The arm leaves the left shoulder and falls outside the knee.
      const shoulder = 73 - 9 * progress(tick, 6, 17);
      return (x: number, y: number) => x < shoulder - Math.abs(y - 39) * 0.21 + edge(y);
    }
    case 1: {
      // Snap. Follow the head over the collar and then down beside the torso.
      const neck = 34 - 11 * progress(tick, 2, 6) + 69 * progress(tick, 11, 19);
      const across = 103 - 39 * progress(tick, 10, 18);
      const collar = 0.48 * (1 - progress(tick, 5, 13));
      return (x: number, y: number) => y < neck - collar * Math.abs(x - 82) + edge(x) && x < across + edge(y);
    }
    case 2: {
      // Buckle. The right leg swings clear under the outstretched hand.
      const hip = 80 + 19 * progress(tick, 4, 13);
      const belt = 51 + 12 * progress(tick, 4, 13);
      return (x: number, y: number) => x >= hip + edge(y) && y >= belt + (x - hip) * 0.23 + edge(x);
    }
    default: {
      // Burst. The entire right flank leaves the spine.
      const hip = 80 + 16 * progress(tick, 6, 16);
      return (x: number, y: number) => x >= hip + Math.max(0, (56 - y) * 0.29) + edge(y);
    }
  }
}

// A one-pixel torn edge on the native seam. Fixed across all exposures.
const edge = (i: number) => ((i * 5 + Math.floor(i / 3)) % 3) - 1;

/** Partition the native decode before upload, into a `part` that is clear. No readback, resampling or duplicate
 *  tissue. */
export function separate(
  body: Uint32Array,
  part: Uint32Array,
  width: number,
  kind: Resident,
  motion: number,
  mirrored: boolean,
  tick: number,
) {
  const leaves = joint(kind, motion, tick);
  let sum = 0,
    count = 0;
  for (let i = 0; i < body.length; i++) {
    if (!body[i]) continue;
    const x = i % width;
    if (!leaves(mirrored ? width - x - 1 : x, Math.floor(i / width))) continue;
    part[i] = body[i]!;
    body[i] = 0;
    sum += x + 0.5 - width / 2;
    count++;
  }
  // The atlas pivots at the feet. Register the flying piece at its own centre,
  // so turning the camera cannot swing the remains around the dead actor.
  return count ? sum / count : 0;
}

/** Additional impulse in the striker's frame. The original animation supplies
 * rotation, separation and the fall; only the blade's extra lift decays here. */
export function bladeFlight(kind: Resident, cut: BladeCut, age: number, side: number) {
  const bug = kind === 'skitter';
  const t = progress(age, 0, cut === 'plunge' ? 0.34 : bug ? 0.54 : 0.68);
  const cast = t * (2 - t);
  const arc = 4 * t * (1 - t);
  const direction = cut === 'left' ? -1 : cut === 'right' ? 1 : 0;
  const lift = cut === 'rise' ? 0.65 : cut === 'plunge' ? 0.1 : bug ? 0.35 : 0.23;
  return {
    across: cast * (side * (bug ? 0.47 : 0.55) + 0.25 * direction),
    forward: cast * (cut === 'plunge' ? 0.46 : 0.26),
    lift: arc * lift,
  };
}
