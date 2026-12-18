// The rooms there are: the Worker opens no other, and a page joins one of these, the first for now; and the game
// whose files they keep.

/** Placeholder, not game design: the owner sets which rooms exist. One room for now, to join and play in. */
export const ROOM_NAMES: readonly [string, ...string[]] = ['probe'];

/** The game a room keeps each player's file for, as the accounts name it, and as the game's own store keys it when it
 *  plays alone: The Hollow Orbit, as its third version saves it. */
export const SAVED_GAME = 'hollow-orbit.3';
