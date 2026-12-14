// The controls combat's agreement scripts, as the page holds them, for the tests that run the script through the page.

import * as agreement from '../../../generated/messages/ts/combatAgreement.ts';
import {
  ARMS_AIM,
  ARMS_ASK,
  ARMS_FIRE_HELD,
  ARMS_FIRE_PRESSED,
  ARMS_LOOK_PITCH,
  ARMS_RELOAD,
  ARMS_SWING_HELD,
  ARMS_SWING_PRESSED,
  ASKS,
} from '../../../generated/messages/ts/combatLayout.ts';
import {
  CONTROLS_CROUCH,
  CONTROLS_FLOATS,
  CONTROLS_FORWARD,
  CONTROLS_JUMP,
  CONTROLS_RUN,
  CONTROLS_SIDEWAYS,
  CONTROLS_YAW,
} from '../../../generated/messages/ts/walkerLayout.ts';
import { type Held, IDLE } from './combat.ts';

/** The controls a row's numbers give, the walker's from `from` on and the arms' after them when `arms`, as the
 *  crates read them: a flag over a half is held. */
export function heldFrom(row: readonly number[], from: number, arms = false): Held {
  const number = (index: number): number => row[from + index] ?? Number.NaN;
  const flag = (index: number): boolean => number(CONTROLS_FLOATS + index) > 0.5;
  return {
    forward: number(CONTROLS_FORWARD),
    sideways: number(CONTROLS_SIDEWAYS),
    yaw: number(CONTROLS_YAW),
    run: number(CONTROLS_RUN) > 0.5,
    crouch: number(CONTROLS_CROUCH) > 0.5,
    jump: number(CONTROLS_JUMP) > 0.5,
    arms: arms
      ? {
          ask: ASKS[number(CONTROLS_FLOATS + ARMS_ASK)] ?? 'nothing',
          swing: { pressed: flag(ARMS_SWING_PRESSED), held: flag(ARMS_SWING_HELD) },
          fire: { pressed: flag(ARMS_FIRE_PRESSED), held: flag(ARMS_FIRE_HELD) },
          aim: flag(ARMS_AIM),
          reload: flag(ARMS_RELOAD),
          pitch: number(CONTROLS_FLOATS + ARMS_LOOK_PITCH),
        }
      : IDLE,
  };
}

/** Every tick of combat's agreement, its controls. */
export function agreedTicks(): Held[] {
  return agreement.SCRIPT.flatMap((phase) => Array<Held>(phase[0] ?? 0).fill(heldFrom(phase, 1, true)));
}
