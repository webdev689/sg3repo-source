// The testspace's own messages between its page and its game thread, beside the game's (`messages.ts`): the paint
// panel's asks one way, what the ship can be painted with the other. A test page's own, not the game's.
import type { ToGame, ToPage } from './messages.ts';

/** The ship's paint: a palette ramp for each of its channels, by the forge's channel names, and the pattern that
 *  trades its primary and secondary paint where it holds, or none. */
export interface Paint {
  readonly ramps: Readonly<Record<string, string>>;
  readonly pattern: string | null;
}

/** What the paint panel can choose from: the ship's channels with the ramps they were drawn on, its patterns, and
 *  every ramp of the palette. */
export interface Paintable {
  readonly channels: readonly { readonly name: string; readonly ramp: string }[];
  readonly patterns: readonly string[];
  readonly ramps: readonly string[];
}

/** What the panel asks of the ship. */
export type Ask =
  /** Paint the ship. */
  | { readonly kind: 'paint'; readonly paint: Paint }
  /** The player asked for reduced motion, or no longer does: the camera keeps square behind the craft. */
  | { readonly kind: 'motion'; readonly reduced: boolean };

/** What the testspace's game thread tells its page. */
export type Said = { readonly kind: 'paintable'; readonly paintable: Paintable };

export type ToTestspace = ToGame | { readonly kind: 'testspace'; readonly ask: Ask };
export type ToSpacePage = ToPage | { readonly kind: 'testspace'; readonly said: Said };

/** A message of the testspace's own, not one of the game's. */
export type Own =
  { readonly kind: 'testspace'; readonly ask: Ask } | { readonly kind: 'testspace'; readonly said: Said };
export const isTestspace = (message: { readonly kind: string }): message is Own => message.kind === 'testspace';

/** What the testspace's keys and buttons do: a test page's own. Keys by where they sit on the keyboard (`code`); a
 *  button as `button<n>`, 0 the main one, 2 the second. The mouse, with the pointer locked, is the stick. */
export const BINDINGS = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  up: ['KeyR'],
  down: ['KeyF'],
  rollLeft: ['KeyQ'],
  rollRight: ['KeyE'],
  yawLeft: ['ArrowLeft'],
  yawRight: ['ArrowRight'],
  noseUp: ['ArrowUp'],
  noseDown: ['ArrowDown'],
  boost: ['ShiftLeft', 'ShiftRight'],
  gear: ['KeyG'],
  blaster: ['button0'],
  missile: ['button2'],
  phaser: ['Space', 'button1'],
} as const satisfies Readonly<Record<string, readonly string[]>>;

export type Action = keyof typeof BINDINGS;
