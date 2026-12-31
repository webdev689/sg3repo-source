// Keep the three places a player can ask "what now?" in step with the room.
// The room alone advances the rescue. Distances only change our prompts.
import { fieldKeys, type FieldControls } from '../../platform/keyBindings.ts';
import { bay, recoveryPrompt, reviveSeconds, type Point } from '../recovery.ts';
import type { Run } from '../run.ts';
import type { Projected } from '../render/g.ts';
import type { Edges } from './screen.ts';
import { angle, clamp } from './shared.ts';

type State = Pick<Run, 'step' | 'rescue' | 'hollow'>;
export type RescuePhase = Exclude<NonNullable<Run['rescue']>['phase'], 'done'>;

export function rescueStep(run: State): RescuePhase | undefined {
  const state = run.rescue;
  if (!state || run.step !== 'search' || state.phase === 'done') return;
  // A fast approach reaches the blade while the loss plate is still fading.
  // Release the shared HUD and touch layer in time for USE, then the strike.
  if (state.phase === 'loss' && (state.age >= lossNotice || run.hollow?.pickup || run.hollow?.taken)) return;
  return state.phase;
}

export function rescueFree(phase?: RescuePhase) {
  return phase === 'find' || phase === 'carry' || phase === 'aid';
}

// Holding interact never takes the movement stick away. Keep the wrist map
// out of the way until the player releases the button or completes the hold.
export function rescueCanMove(phase: RescuePhase) {
  return rescueFree(phase) || phase === 'revive' || phase === 'loss';
}

export const lossNotice = 2.5;

export function holdKey(touch: boolean, pad: boolean, prefs?: FieldControls) {
  return touch ? 'Hold USE' : pad ? 'Hold A' : 'Hold ' + fieldKeys(prefs).interact;
}

export function rescueStop(phase: RescuePhase, player: Point) {
  if (phase !== 'find' && phase !== 'carry' && phase !== 'aid') return null;
  const carry = phase === 'carry';
  const prompt = recoveryPrompt(phase, bay.name, player, phase === 'find' ? bay.fallen : bay.safe, 1.1);
  const title = carry ? 'Safe ground' : bay.name;
  const hint = carry ? 'Blue floor marking' : phase === 'find' ? 'Beside the conduit' : 'Unconscious';
  const approach = carry ? 'Carry Hale to the blue mark' : phase === 'find' ? 'Move to Hale' : 'Return to Hale';
  return { ...prompt, title, hint, approach };
}

export function rescueGuide(phase: Exclude<RescuePhase, 'loss'>, touch: boolean, pad: boolean, prefs?: FieldControls) {
  const use = touch ? 'Tap Use' : pad ? 'Press A' : 'Press ' + fieldKeys(prefs).interact;
  switch (phase) {
    case 'find':
      return { order: 'Get Hale clear', action: 'The conduit is failing.', hint: use + ' beside Hale to lift him.' };
    case 'lift':
    case 'carry':
      return { order: 'Carry Hale to safety', action: 'Walk to the blue floor mark.', hint: use + ' to set him down.' };
    case 'lower':
    case 'blast':
      return { order: 'Take cover', action: 'Stay clear of the conduit.', hint: '' };
    case 'aid':
    case 'revive':
      return {
        order: 'Revive Hale',
        action: holdKey(touch, pad, prefs) + ' for ' + reviveSeconds + ' seconds.',
        hint: 'Releasing resets your progress.',
      };
  }
}

// The direction arrow follows the same heading as forward movement.
export function rescueBearing(player: Point & { yaw: number }, target: Point) {
  return angle(Math.atan2(target.x - player.x, player.z - target.z) - player.yaw);
}

export function rescueMarker(point: Projected, edge: Edges, touch: boolean) {
  const left = edge.l + 36,
    right = 732 + edge.r;
  const top = edge.t + 114,
    bottom = 335 + edge.b;
  if (point.depth <= 0.05 || point.x < left || point.x > right || point.y < top || point.y > bottom) return null;
  // Keep a floating guide out of the lower thumb zones on short displays.
  const y = touch && (point.x < 162 + edge.l || point.x > 554 + edge.r) ? Math.min(point.y, 192 + edge.b) : point.y;
  return { x: Math.round(point.x), y: Math.round(clamp(y, top, bottom)) };
}
