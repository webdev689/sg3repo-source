import { type ChartState, groundSite, passage, refusal } from './conquestTypes.ts';

type Goal = 'intel' | 'scouted' | 'crew' | 'range' | 'operations' | 'court';
type Mode = { touch: boolean; padMode?: boolean };
type Cue = NonNullable<ChartState['firstWatch']>;

function afterIntel(state: ChartState, region: string) {
  if (state.guest) {
    if (state.level === 3 && state.at === state.world && state.chosen?.at === region && !refusal(state))
      return state.chosen.locked ? 'Your leader has locked in the mission.' : 'View mission for your leader’s pick.';
    return 'Your leader picks the mission.';
  }
  if (state.theater && !state.theater.pledge) return 'Join a faction before planning.';
  if (refusal(state)) return 'Find a front open to your faction.';
  if (passage(state) === 'warp') return 'Warp there to plan a mission.';
  if (state.level < 3) return 'View landing sites to pick a region.';
  return 'Lock in a mission to open the pads.';
}

/** Read the same selection as the map. Inspecting a planet is safe even aboard another
 * commander's vessel or without a war report. Planning a mission would contact the room. */
export function watchChart(
  state: ChartState,
  { touch, padMode }: Mode,
  goal: Goal | undefined,
): { done: boolean; hint: string } {
  const clear = () => {
    delete state.firstWatch;
    return { done: false, hint: '' };
  };
  if (!goal || state.cinematic || state.tools || state.course || state.plan || state.modal) return clear();
  const cue = (hint: string, target: Cue['target'] = '') => {
    state.firstWatch = { hint, target };
    return { done: false, hint };
  };
  const back = touch ? 'Tap the back arrow' : padMode ? 'Press B' : 'Press Esc';
  if (state.details) {
    const site = groundSite(state);
    if ((goal === 'intel' || goal === 'scouted') && site)
      return { ...cue(afterIntel(state, site.at)), done: goal === 'intel' };
    return cue(touch ? 'Tap Map to go back.' : back + ' to close Intel.', 'details');
  }
  if (goal === 'scouted') return clear();
  if (goal === 'intel') {
    if (groundSite(state))
      return cue(
        touch ? 'Tap Intel to scout ahead.' : padMode ? 'Point at Intel and press A.' : 'Press I to read Intel.',
        'details',
      );
    // The ship shortcut can open Raum or a gas planet. Back out of the local orbit and its system.
    if (state.level >= 2) return cue(back + ' to zoom out.', 'up');
    return cue(
      touch
        ? 'Tap a planet with solid ground.'
        : padMode
          ? 'Use the D-pad to find solid ground.'
          : 'Use Left or Right for solid ground.',
    );
  }
  if (goal === 'court' && state.at?.id !== state.map.hub) {
    if (state.guest) return cue('Your leader can return to Raum.');
    if (state.world.id === state.map.hub) return cue('Choose Warp to Raum to return.');
    return cue(touch || padMode ? 'Find Raum to reach Sol Court.' : 'Find Raum with M.', 'index');
  }
  if (state.level) return cue(back + ' to zoom out.', 'up');
  const place = { crew: 'Crew', range: 'the range', operations: 'Operations', court: 'Sol Court' }[goal];
  return cue(back + ' to leave for ' + place + '.', 'bridge');
}
