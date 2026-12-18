/**
 * One thing the player did, as the page heard it, in the order it happened. Positions are CSS pixels from the canvas's
 * top left; moves and wheel turns are summed between other events, so a frame carries one of each in a row.
 */
export type InputEvent =
  /** A key went down or up: `code` is where it sits on the keyboard, `key` what it types in the player's layout. */
  | {
      readonly kind: 'key';
      readonly code: string;
      readonly key: string;
      readonly down: boolean;
      readonly repeat: boolean;
    }
  /** A pointer went down on the canvas, or up anywhere; a finger moved; a pointer was cancelled, or a finger's
   *  capture lost. `type` is the browser's `pointerType` (`mouse`, `touch`, `pen`); `button` is 0 for the main one,
   *  2 the second; `x` and `y` are CSS pixels from the canvas's top left, as a move's are. */
  | {
      readonly kind: 'pointer';
      readonly phase: 'down' | 'move' | 'up' | 'cancel' | 'lost';
      readonly id: number;
      readonly type: string;
      readonly button: number;
      readonly x: number;
      readonly y: number;
    }
  /** The mouse moved: where it is now, and how far the mouse itself moved, which a locked pointer still reports. */
  | { readonly kind: 'move'; readonly x: number; readonly y: number; readonly dx: number; readonly dy: number }
  /** The wheel turned, in CSS pixels each way. */
  | { readonly kind: 'wheel'; readonly dx: number; readonly dy: number }
  /** The pointer was locked to the canvas, or let go. */
  | { readonly kind: 'lock'; readonly held: boolean }
  /** The page lost the keyboard: every key and button held is up, though no event said so. */
  | { readonly kind: 'blur' };

/** The pad as read this frame: each button's press from 0 to 1, and whether the browser counts it pressed, and each
 *  stick's axis from -1 to 1, laid out as the browser's standard pad where `standard`. */
export interface Pad {
  readonly standard: boolean;
  readonly buttons: readonly number[];
  readonly pressed: readonly boolean[];
  readonly axes: readonly number[];
}
