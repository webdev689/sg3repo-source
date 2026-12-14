// The testground's own messages between its page and its game thread, beside the game's (`messages.ts`): the panel's
// asks one way, what the figure is and can play the other. A test page's own, not the game's.
import type { ToGame, ToPage } from './messages.ts';
import type { AimPlace } from './testgroundAim.ts';
import type { Feel } from './testgroundFeel.ts';

/** The forge's one body, unisex, as the testground names it. */
export const BODIES = ['unisex'] as const;
export type Body = (typeof BODIES)[number];

/** The palette's skin ramps a figure's skin can take: the forge renders skin on the middle one. */
export const SKINS = ['skin_fair', 'skin_mid', 'skin_deep'] as const;
export type Skin = (typeof SKINS)[number];

/** What a figure can hold in hand: nothing, the blade or the rifle. Both are always carried, stowed when not held. */
export const WEAPONS = ['none', 'blade', 'rifle'] as const;
export type Weapon = (typeof WEAPONS)[number];

/** The sights the rifle's integrated rail takes, one fitted at a time: iron sights, a red dot or an optic. */
export const SIGHTS = ['iron', 'reddot', 'optic'] as const;
export type Sight = (typeof SIGHTS)[number];

/** The outfits a figure may wear: none, the USC patrol's watch suit or the Meridian set. */
export const OUTFITS = ['none', 'usc_patrol', 'meridian'] as const;
export type Outfit = (typeof OUTFITS)[number];

/** The hair styles the forge draws on the body, any of which a figure may wear. */
export const HAIRS = [
  'crop',
  'shoulder',
  'tied',
  'topknot',
  'warrior',
  'crest',
  'long',
  'short',
  'braid',
  'tails',
  'crown',
  'bun',
  'sidebraid',
  'ponytail',
] as const;
export type Hair = (typeof HAIRS)[number];

/** How the figure is dressed: its body, its skin, its hair, the outfit it wears and whether it wears that outfit's
 *  helmet. */
export interface Dress {
  readonly body: Body;
  readonly skin: Skin;
  readonly hair: Hair;
  readonly outfit: Outfit;
  readonly helmet: boolean;
}

/** The figure as the panel shows it: its dress, the weapon in hand or being drawn, whose eyes the view is, and the
 *  sight fitted on the rifle. */
export interface Shown {
  readonly dress: Dress;
  readonly weapon: Weapon;
  readonly firstPerson: boolean;
  readonly sight: Sight;
}

/** What the panel asks of the figure. */
export type Ask =
  /** Change these parts of the dress, keeping the rest: two asks sent before the thread answers both hold. */
  | { readonly kind: 'dress'; readonly dress: Partial<Dress> }
  /** Draw this weapon, holstering the one in hand first; `none` holsters it. */
  | { readonly kind: 'arm'; readonly weapon: Weapon }
  | { readonly kind: 'person'; readonly first: boolean }
  /** Play this move of the forge's index once, where the figure stands. */
  | { readonly kind: 'play'; readonly move: string }
  /** Fit this sight on the rifle's rail. */
  | { readonly kind: 'sight'; readonly sight: Sight }
  /** Lay the attack feel over the swings and shots as the panel sets it. */
  | { readonly kind: 'feel'; readonly feel: Feel }
  /** Stand third person's aiming view at `place`; `held` keeps the camera in it while the place is set by eye. */
  | { readonly kind: 'aim'; readonly place: AimPlace; readonly held: boolean }
  /** The player asked for reduced motion, or no longer does: the view stays still. */
  | { readonly kind: 'motion'; readonly reduced: boolean };

/** What the testground's game thread tells its page. */
export type Said =
  /** Every move the forge's index holds for the figure's body, to play from the panel. */
  | { readonly kind: 'moves'; readonly moves: readonly string[] }
  /** The figure as it is now, after a key changed it. */
  | { readonly kind: 'shown'; readonly shown: Shown };

/** Every message the testground's page sends its game thread. */
export type ToTestground = ToGame | { readonly kind: 'testground'; readonly ask: Ask };
/** Every message the testground's game thread sends its page. */
export type ToTestPage = ToPage | { readonly kind: 'testground'; readonly said: Said };

/** A message of the testground's own, not one of the game's: an ask one way, what is said the other. */
export type Own =
  { readonly kind: 'testground'; readonly ask: Ask } | { readonly kind: 'testground'; readonly said: Said };
export const isTestground = (message: { readonly kind: string }): message is Own => message.kind === 'testground';

/** What the testground's keys and buttons do: a test page's own, not game design, taken from No Shores' testground
 *  where it has them. Keys by where they sit on the keyboard (`code`); a button as `button<n>`, 0 the main one, 2 the
 *  second, 3 the back side button. */
export const BINDINGS = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  turnLeft: ['ArrowLeft'],
  turnRight: ['ArrowRight'],
  lookUp: ['ArrowUp', 'Insert'],
  lookDown: ['ArrowDown', 'Delete'],
  run: ['ShiftLeft', 'ShiftRight'],
  crouch: ['KeyC'],
  jump: ['Space'],
  person: ['KeyV', 'button3'],
  blade: ['Digit1'],
  rifle: ['Digit2'],
  ready: ['KeyZ'],
  swing: ['button2'],
  aim: ['button2'],
  fire: ['button0'],
  reload: ['KeyR'],
  helmet: ['KeyH'],
} as const satisfies Readonly<Record<string, readonly string[]>>;

export type Action = keyof typeof BINDINGS;
