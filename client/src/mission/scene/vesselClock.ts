// The clock of the films aboard the vessel, which their picture (vesselFilm.ts), their sound (vesselSound.ts) and the
// elegy's score all keep to.

/** When each film leaves the view of the vessel from space for its deck, seconds in. */
export const ABOARD = { boarding: 17.6, foundries: 4.7 } as const;
/** When the recruit starts across the deck, when the commander starts out of the dark, and when the light finds their
 *  face. */
export const WALKS = { recruit: 17.9, commander: 35.9 } as const;
export const KNOWN = 39.2;
/** When the Foundries' marks go up over the table, and when all four are lit for the player to choose. */
export const MARKS = { up: 5.6, all: 23.4 } as const;
/** When the commander salutes, and how long after them the recruit. */
export const SALUTE = { at: 6.7, after: 0.24 } as const;
