// The rooms there are: the Worker opens no other, and a page joins one of these, the first for now; the game
// whose files they keep, and the commander slots each player has a file in.

/** Placeholder, not game design: the owner sets which rooms exist. One room for now, to join and play in. */
export const ROOM_NAMES: readonly [string, ...string[]] = ['probe'];

/** The game a room keeps each commander's file for, as the accounts name it, and as the game's own store keys it when
 *  it plays alone: The Hollow Orbit, as its third version saves it. */
const SAVED_GAME = 'hollow-orbit.3';

/** How many commanders an account has room for, each in a slot of its own, numbered from 0. */
export const SLOTS = 4;

/** The name the commander in `slot` is kept under. The first slot's is the one every commander had before the slots,
 *  so a player from then finds theirs there. */
export const savedGame = (slot: number): string => (slot === 0 ? SAVED_GAME : `${SAVED_GAME}.slot-${slot + 1}`);

/** `value` as a slot's number, or null when it is none. */
export const slotOf = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < SLOTS ? value : null;
