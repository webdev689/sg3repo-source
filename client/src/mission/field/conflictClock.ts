// One timetable for the outdoor survey, its traffic and the distant guns the listener hears.
import { fronts } from './fronts.ts';
import { roadZ } from './ground.ts';
import { cos, sin } from './kit.ts';

export function convoyAt(t: number, i: number) {
  const x = t * 12.8 - 102 - [0, 15, 39][i]! + 2.3 * sin(t * 0.32 + i * 3);
  const u = ((((x + 143) % 286) + 286) % 286) - 143,
    z = roadZ - 1.56 + (i % 2) * 3.54 + 0.39 * sin(t * 0.41 + 1.43 * i);
  return { x: u, z };
}

// The cruiser screen crosses above three distant battle lines. The player never sees these hulls
// skimming a rooftop. The separate Fletcher close-support pass remains tied to the extraction cue.
export function airframe(t: number, i: number) {
  if (i >= 10) {
    // A nearer formation gives parallax as the survey dives below it.
    const j = i - 10;
    return { x: ((t * 21 + 524 - j * 33) % 1280) - 640, y: 132 + j * 6, z: -70 - j * 7 - (j % 2) * 17 };
  }
  const leader = i < 4;
  // A pair of interceptors returns against the flow of the convoy.
  const velocity = [9.1, 11.6, 8.3, 12.2, 21.3, -23.8, 16.2, 19.6, -17.4, 26.2][i]!;
  const offset = leader ? [-192, -103, 54, 178][i]! : -146 + (i - 4) * 53;
  const x = ((((t * velocity + offset + 640) % 1280) + 1280) % 1280) - 640;
  const y = leader ? 151 + 17 * i + 3 * sin(t * 0.21 + i) : 117 + (i % 3) * 11 + 2 * sin(i + t * 0.48);
  const z = (leader ? -391 - i * 28 : -263 - (i - 4) * 18) + 6 * sin(t * 0.11 + 2.1 * i);
  return { x, y, z };
}

/** The visible ground flashes, with seconds since impact for the distant report. */
export function groundBurst(t: number, i: number, j: number) {
  const front = fronts[i]!;
  const x = front.x + sin(j * 4.73 + i) * front.spread * 1.23;
  const z = front.z + cos(j * 10.2 + i * 3) * 9.81;
  const age = (t + 2.73 * j + i * 1.6) % (4.33 + i * 0.19);
  return { x, z, age };
}

export const breachArc = { x: 13, y: 9.67, z: -43, age: (t: number) => ((t * 0.83) % 1) / 0.83 };
