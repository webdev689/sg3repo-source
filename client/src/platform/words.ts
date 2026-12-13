/**
 * Every line the game shows a player, in one place, so each thing is said one way. Each is one sentence of twelve
 * words at most that says what stopped the game and what to do.
 */
export const WORDS = {
  noWebGpu: 'This browser cannot draw the game: use the newest Chrome or Safari.',
  noAdapter: 'The graphics card cannot draw the game: update its drivers.',
  notLoaded: 'The game failed to load: check your connection, then reload.',
  notStarted: 'The game failed to start: reload the page to try again.',
  lost: 'The graphics card stopped drawing: reload the page.',
  faulted: 'Part of the game failed: reload the page if it looks wrong.',
} as const;

/** A line the game may show, by its name. */
export type Line = keyof typeof WORDS;
