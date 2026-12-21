import type { MissionState, RescueState } from '../rules/mission.ts';

type Cue = readonly [number, number, 'You' | 'Venn', string];

// Each new action interrupts the previous exchange. No line runs on a timer
// measured from the start of Search. A player may spend minutes finding a key.
export const rescueLines: Partial<Record<RescueState['phase'], readonly Cue[]>> = {
  find: [
    [0.22, 2.1, 'You', 'Hale? Hey. Can you hear me?'],
    [2.36, 4.91, 'Venn', 'That conduit’s live. Get him clear.'],
  ],
  lift: [[0.44, 2.05, 'You', 'Come on. I’ve got you.']],
  carry: [[0.28, 2.48, 'Venn', 'By the seat. See the blue lights?']],
  lower: [[0.51, 1.78, 'You', 'Easy. Easy.']],
  blast: [[2.06, 3.58, 'You', 'He’s not breathing.']],
  // Releasing the control re-enters Aid. Leave that phase silent so the
  // player can retry without restarting the call or hearing a failure cue.
  revive: [[1.23, 2.9, 'You', 'Stay with me, Ben.']],
  loss: [
    [0.71, 2.78, 'You', 'I got him clear, Venn.'],
    [3.18, 4.95, 'Venn', 'I know you did.'],
  ],
};

export function rescueLine(run: MissionState): MissionState['note'] {
  const state = run.rescue;
  if (!state) return null;
  const cue = rescueLines[state.phase]?.find(([start, end]) => state.age >= start && state.age < end);
  if (!cue) return null;
  const [start, finish, who, script] = cue;
  const text = state.phase === 'loss' && who === 'You' && run.profile?.intro ? 'I got him clear. I did.' : script;
  const origin = run.t - state.age;
  return { who, text, born: origin + start, end: origin + finish, tag: null };
}
