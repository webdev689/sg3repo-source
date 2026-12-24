// The sounds the game's thread asks of the page that follow something in the world: a fall, a source passing overhead,
// whatever goes on for as long as its maker does, and a rescue.
import type { Spot } from './messages.ts';

/** A single outdoor wound, fall or follow-up hit, using the same facing as the soldier. */
export interface FallSound {
  readonly actor: number;
  readonly take: string;
  readonly direction: number;
  /** Where the soldier falls. */
  readonly at: Spot;
  readonly gain: number;
}

/** A source in the opening survey. Moving takes carry their current playback offset in seconds. */
export interface SurveyCue {
  readonly id:
    | 'orbit.convoy'
    | 'panther.drive'
    | 'panther.tyres'
    | 'orbit.blast'
    | 'orbit.auto'
    | 'orbit.plasma'
    | 'hull.wireSnap';
  readonly gain: number;
  readonly pan: number;
  readonly rate: number;
  readonly offset?: number;
}

/** A sound that goes on for as long as what makes it, by the sheet's name `voice`; `id` tells it from others alike. */
export interface HeldSound {
  readonly id: string;
  readonly voice: string;
  /** How much of its own level, and how many times its own speed. */
  readonly gain: number;
  readonly rate: number;
  readonly pan: number;
}

/** The carried soldier's rig and body, through a rescue's phases. */
export interface RescueSound {
  readonly phase: 'find' | 'lift' | 'carry' | 'lower' | 'blast' | 'aid' | 'revive' | 'loss';
  readonly age: number;
  readonly wire: { readonly pan: number; readonly gain: number };
  readonly body: { readonly pan: number; readonly gain: number };
}
