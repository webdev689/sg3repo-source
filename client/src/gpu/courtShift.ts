import { districtPoint } from './districtMesh.ts';
import { residentHz, shortest, type City, type Person } from './raumData.ts';

type Track = Person['track'];
// Gesture timing stays on the original six-sample clock. The additional
// actions specify posture and reuse each outfit's own upper-body clip.
export const seatedActions = {
  sitDown: 'idle',
  sit: 'idle',
  sitRead: 'read',
  sitLeft: 'glanceLeft',
  sitRight: 'glanceRight',
  getUp: 'idle',
} as const;
export type SeatAction = keyof typeof seatedActions;
export const settleTicks = 8;
export function seatClip(action: string) {
  return Object.hasOwn(seatedActions, action) ? seatedActions[action as SeatAction] : undefined;
}

type Task =
  | SeatAction
  | 'read'
  | 'work'
  | 'wave'
  | 'point'
  | 'glanceLeft'
  | 'glanceRight'
  | 'idle'
  | 'talk'
  | 'listen'
  | 'load'
  | 'unload'
  | 'salute';
type Face = 'left' | 'right' | 'near' | 'far' | 'via';
export type Stop = [x: number, z: number, face: Face, ...tasks: Task[]];
interface Post {
  x: number;
  z: number;
  yaw: number;
  tasks: Task[];
}

// A district's left and right are as seen walking out from Sol Court.
// In the plaza the same directions use world +X and +Z. "via" only bends a path.
function post(district: number, [x, z, face, ...tasks]: Stop): Post {
  const across = Number(face === 'right') - Number(face === 'left');
  const along = Number(face === 'far') - Number(face === 'near');
  if (district < 0) return { x, z, yaw: Math.atan2(across, along), tasks };
  const location = districtPoint(district, x, 0, z);
  const toward = districtPoint(district, x + across, 0, z + along);
  return { x: location[0], z: location[2], yaw: Math.atan2(toward[0] - location[0], toward[2] - location[2]), tasks };
}

/** Sample only at city load. The original resident player interpolates these tracks for
 * the actor, projected shadow, speech and the view through the transfer. */
function shift(city: City, district: number, stops: Stop[]): Track {
  const posts = stops.map((stop) => post(district, stop));
  const track: Track = [];
  const duration = (clip: string) =>
    clip === 'sitDown' || clip === 'getUp'
      ? settleTicks
      : Math.ceil(city.cutData.periods[seatClip(clip) ?? clip]! * residentHz);
  let loaded = false;
  let heading = posts[0]!.yaw;
  const turn = (x: number, z: number, toward: number) => {
    const angle = shortest(heading, toward, 1) - heading;
    const ticks = Math.round((Math.abs(angle) * residentHz) / 3);
    for (let i = 0; i < ticks; i++) track.push([x, z, heading + (angle * i) / ticks, loaded ? 'carryIdle' : 'idle', 0]);
    heading = toward;
  };
  for (const [index, here] of posts.entries()) {
    const next = posts[(index + 1) % posts.length]!;
    const { x, z, yaw, tasks } = here;
    const hold = (clip: string, ticks = duration(clip)) => {
      for (let i = 0; i < ticks; i++) track.push([x, z, heading, clip, 0]);
    };
    if (tasks.length) turn(x, z, yaw);
    for (const task of tasks) {
      if (task === 'listen') hold('idle', duration('talk'));
      else if (task === 'load') {
        hold('work');
        hold('carryIdle');
        loaded = true;
      } else if (task === 'unload') {
        hold('carryIdle');
        hold('work');
        loaded = false;
      } else hold(task);
    }
    const across = next.x - x;
    const along = next.z - z;
    if (!across && !along) continue;
    turn(x, z, Math.atan2(across, along));
    // Short acceleration and braking ramps. Keep the loaded gait slower
    // than the empty return and the crate in both hands through corners.
    const ticks = Math.ceil((Math.hypot(across, along) * residentHz) / (loaded ? 1.08 : 1.28)) + 1;
    for (let i = 0; i < ticks; i++) {
      const fraction = i === 0 ? 0 : (i - 0.5) / (ticks - 1);
      track.push([x + across * fraction, z + along * fraction, heading, loaded ? 'carry' : 'walk', 0]);
    }
  }
  // Finish the turn before wrapping so even the final segment uses normal foot speed.
  const first = posts[0]!;
  turn(first.x, first.z, first.yaw);
  return track;
}

function start(track: Track, phase: number): Track {
  // Start a clip only when the actual pose changes. Walking round a bend
  // or pivoting with a parcel must not reset the feet or the carry bob.
  const begin = Math.max(
    0,
    track.findIndex((sample, i) => sample[3] !== track.at(i - 1)![3]),
  );
  let age = 0;
  for (let i = 0; i < track.length; i++) {
    const k = (begin + i) % track.length;
    const sample = track[k]!;
    if (sample[3] !== track.at(k - 1)![3]) age = 0;
    sample[4] = age++ / residentHz;
  }
  const cut = phase % track.length;
  return track.slice(cut).concat(track.slice(0, cut));
}

export function postTrack(city: City, district: number, stops: Stop[], phase: number): Track {
  return start(shift(city, district, stops), phase);
}

/** Both speakers meet on the same beat even when their walks have different lengths. */
export function pairedTracks(city: City, district: number, left: Stop[], right: Stop[], phase: number): [Track, Track] {
  const first = shift(city, district, left);
  const second = shift(city, district, right);
  const shorter = first.length < second.length ? first : second;
  const wait = Math.abs(first.length - second.length);
  const [x, z, yaw] = shorter[0]!;
  for (let i = 0; i < wait; i++) shorter.push([x, z, yaw, 'idle', 0]);
  return [start(first, phase), start(second, phase)];
}
