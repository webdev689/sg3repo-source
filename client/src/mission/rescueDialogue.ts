import type { MissionState, RescueState } from '../rules/mission.ts';

type Cue = readonly [number, number, 'You' | 'Venn', string];

// Each new action interrupts the previous exchange. No line runs on a timer
// measured from the start of Search. A player may spend minutes finding a key.
export const rescueLines: Partial<Record<RescueState['phase'], readonly Cue[]>> = {
  find: [
    [0.22, 2.4, 'You', 'Commander, Hale is in here with me.'],
    [2.6, 6.2, 'Venn', 'I’m getting unstable readings. Get him clear of the conduit.'],
  ],
  lift: [[0.44, 2.05, 'You', 'I’ve got you, man.']],
  carry: [[0.28, 2.48, 'Venn', 'Set him down nearby.']],
  lower: [[0.51, 1.78, 'You', 'Easy. Easy.']],
  blast: [[2.06, 3.58, 'You', 'He’s not breathing.']],
  // Releasing the control re-enters Aid. Leave that phase silent so the
  // player can retry without restarting the call or hearing a failure cue.
  revive: [[1.23, 2.9, 'You', 'Stay with me, Ben.']],
  loss: [
    [0.3, 2.05, 'You', 'We’re clear. Still no response.'],
    [2.25, 3.8, 'You', 'I really tried. He’s gone.'],
    [4, 6.1, 'Venn', 'I know, kid. We gotta keep moving.'],
  ],
};

export function rescueLine(run: MissionState): MissionState['note'] {
  const state = run.rescue;
  if (!state) return null;
  const cue = rescueLines[state.phase]?.find(([start, end]) => state.age >= start && state.age < end);
  if (!cue) return null;
  const [start, finish, who, text] = cue;
  const origin = run.t - state.age;
  return { who, text, born: origin + start, end: origin + finish, tag: null };
}
