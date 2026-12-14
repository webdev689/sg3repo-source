/**
 * Every line the game shows a player, in one place, so each thing is said one way. Each is one sentence of twelve
 * words at most that says what blocks the game, and what to do or what the game does about it. A line for a room's
 * close says it as the rooms' own reason does, where the player has the same thing to do.
 */
export const WORDS = {
  noWebGpu: 'This browser cannot draw the game: use the newest Chrome or Safari.',
  noAdapter: 'This browser cannot use the graphics card: update drivers or switch browsers.',
  notLoaded: 'The game failed to load: check your connection, then reload.',
  notStarted: 'The game failed to start: reload the page to try again.',
  lost: 'The graphics card stopped drawing: reload the page.',
  faulted: 'Part of the game failed: reload the page if it looks wrong.',
  rejoining: 'Lost the room: joining again.',
  roomFull: 'The room is full: joining again soon.',
  crowded: 'Too many joins from your network: joining again soon.',
  signInDown: 'Sign-in is not answering: joining again soon.',
  tooManyTries: 'Too many sign-in tries: joining again when sign-in allows.',
  tooManyNewPlayers: 'Too many new players right now: joining again when sign-in allows.',
  elsewhere: 'You joined from another tab: reload this page to play here.',
  updated: 'The game was updated: reload the page.',
  unknownRoom: 'There is no such room: reload the page.',
  unreadable: 'The room could not read the game: reload the page.',
  outOfOrder: "The game's moves came out of order: reload the page.",
  flood: 'The game sent too much too fast: reload the page.',
  tooBig: 'The game sent too much at once: reload the page.',
  away: 'You were away too long: play to join again.',
  noRenders: 'No figure renders yet: run python -I tools/forge/render.py --all.',
  noShipRenders: 'No ship renders yet: run python -I tools/forge/shiprender.py.',
} as const;

/** A line the game may show, by its name. */
export type Line = keyof typeof WORDS;
