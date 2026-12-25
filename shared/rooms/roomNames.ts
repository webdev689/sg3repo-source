// The rooms there are: the Worker opens no other, and a page joins these; the game whose files they keep, and the
// commander slots each player has a file in.

/** What a page asks the accounts for to play its own run, which is played alone. The accounts name the room after the
 *  account (`runRoom`), so an account's tabs meet in one room and no other account's ticket names it. */
export const RUN = 'run';
export const runRoom = (account: string): string => `${RUN}-${account}`;

/** Sol Court, whose copies hold `COURT_PLACES` commanders each: the Worker finds the first with a place. */
export const COURT = 'court';
/** How many share one Sol Court, as the owner set it. */
export const COURT_PLACES = 16;

/** How many players see each other's vessels round one planet, as the owner set it. */
export const ORBIT_PLACES = 50;

/** The deck a Company shares, aboard its leader's vessel. The accounts name the room after the Company, so only a
 *  ticket given to one of its members names it. */
export const VESSEL = 'vessel';
export const vesselRoom = (company: string): string => `${VESSEL}-${company}`;

/** Where a Company musters at its transmat pads and the mission it goes down to is run, named after the Company as its
 *  deck is. */
export const MISSION = 'mission';
export const missionRoom = (company: string): string => `${MISSION}-${company}`;
/** The same for a player in no Company, whose missions are run in a room of their own, named after their account. */
export const soloRoom = (account: string): string => `solo-${account}`;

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
