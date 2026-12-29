// Use the four existing stereo reflections. Crossfade their gains and low pass,
// never delay times. Crossing a threshold cannot bend the pitch of a rifle.
import type { Reflection } from '../platform/messages.ts';
import { ECHOES } from './scoreTables.ts';

export const profiles = {
  duct: [4900, 0.47, 1.32, 0.76, 0.31, 0.1],
  steel: [4100, 0.58, 1.06, 0.96, 0.82, 0.74],
  hold: [2660, 0.52, 0.98, 1.21, 0.84, 0.69],
  tunnel: [1720, 0.67, 0.77, 1.17, 1.33, 1.07],
  stone: [2080, 0.85, 0.69, 1.08, 1.52, 1.75],
  chamber: [2980, 0.91, 0.64, 0.92, 1.6, 2.2],
} as const satisfies Record<Reflection, readonly number[]>;
interface Chamber {
  filter: AudioParam;
  taps: AudioParam[];
  base: number;
  active: Reflection | null;
}
const spaces = new WeakMap<GainNode, Chamber>();
export function reflections(wet: GainNode, filter: AudioParam, taps: AudioParam[]) {
  spaces.set(wet, { filter, taps, base: 0, active: null });
}
export function roomSend(wet: GainNode, level: number, when: number) {
  const room = spaces.get(wet);
  if (room) room.base = level;
  wet.gain.setTargetAtTime(room?.active ? profiles[room.active][1] : level, when, 0.12);
}
export function acoustics(wet: GainNode, mode: Reflection | null, when: number) {
  const room = spaces.get(wet);
  if (!room || room.active === mode) return;
  room.active = mode;
  const profile = mode && profiles[mode];
  room.filter.setTargetAtTime(profile?.[0] ?? 2530, when, 0.16);
  room.taps.forEach((tap, i) => tap.setTargetAtTime(ECHOES[i]![1] * (profile?.[i + 2] ?? 1), when, 0.12));
  wet.gain.cancelScheduledValues(when);
  roomSend(wet, room.base, when);
}
