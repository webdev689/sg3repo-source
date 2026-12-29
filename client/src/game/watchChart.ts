import { type ChartState, groundSite } from './conquestTypes.ts';

type Goal = 'intel' | 'crew' | 'operations' | 'court';
type Mode = { touch: boolean; padMode?: boolean };
type Cue = NonNullable<ChartState['firstWatch']>;

/** Read the same selection as the map. Inspecting a planet is safe even aboard another
 * commander's vessel or without a war report. Planning a mission would contact the room. */
export function watchChart(
  state: ChartState,
  { touch, padMode }: Mode,
  goal: Goal | undefined,
): { done: boolean; hint: string } {
  const clear = (done = false) => {
    delete state.firstWatch;
    return { done, hint: '' };
  };
  if (!goal || state.cinematic || state.tools || state.course || state.plan || state.modal) return clear();
  const cue = (hint: string, target: Cue['target'] = '') => {
    state.firstWatch = { hint, target };
    return { done: false, hint };
  };
  const back = touch ? 'Tap the back arrow' : padMode ? 'Press B' : 'Press Esc';
  if (state.details) {
    if (goal === 'intel' && groundSite(state)) return clear(true);
    return cue(touch ? 'Tap Map to go back.' : back + ' to close Intel.', 'details');
  }
  if (goal === 'intel') {
    if (groundSite(state))
      return cue(
        touch ? 'Tap Intel to scout ahead.' : padMode ? 'Point at Intel and press A.' : 'Press I to read Intel.',
        'details',
      );
    // The ship shortcut can open Raum or a gas planet. Its arrows cycle sites, not planets.
    if (state.level >= 2) return cue(back + ' to zoom out.', 'up');
    if (state.world.kind === 'gas') return cue('Pick a planet with solid ground.');
    return cue(
      touch ? 'Tap another planet.' : padMode ? 'Use the D-pad to pick a planet.' : 'Pick a planet with Left or Right.',
    );
  }
  if (goal === 'court' && state.at?.id !== state.map.hub) {
    if (state.guest) return cue('Your leader can return to Raum.');
    return state.world.id === state.map.hub
      ? cue('Sol Court is on Raum.')
      : cue('Find Raum to reach Sol Court.', 'index');
  }
  if (state.level) return cue(back + ' to zoom out.', 'up');
  const place = { crew: 'Crew', operations: 'Operations', court: 'Sol Court' }[goal];
  return cue(back + ' to leave for ' + place + '.', 'bridge');
}
