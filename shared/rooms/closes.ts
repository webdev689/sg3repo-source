// Every way a room closes a socket, in one table: the rooms' Worker, every room's host and the page read it. The page
// acts on the code and shows the reason as it is, so each reason says what blocks and what to do.

/** A socket's close: its code, and the words a player reads. */
export interface Close {
  readonly code: number;
  readonly reason: string;
}

/** Each close by what happened. 1000 to 1013 are the codes WebSocket defines; 4001 and on are the game's own. */
export const CLOSES = {
  /** The player left. */
  left: { code: 1000, reason: 'You left the room.' },
  /** A message the room cannot read, or one in another protocol's shape. */
  notAMessage: { code: 1008, reason: 'The room could not read the game: reload the page.' },
  /** An input that skipped one, or a message before the room answered the hello. */
  outOfOrder: { code: 1008, reason: "The game's moves came out of order: reload the page." },
  /** More messages than an honest page sends. */
  flood: { code: 1008, reason: 'The game sent too much too fast: reload the page.' },
  /** A message over the most bytes one may have, refused unread. */
  tooBig: { code: 1009, reason: 'The game sent too much at once: reload the page.' },
  /** The room's WebAssembly failed; the room starts over. */
  failed: { code: 1011, reason: 'The room stopped working: join again.' },
  full: { code: 1013, reason: 'The room is full: try again soon.' },
  /** One network plays in all its places in the room, holds too many sockets that do not play yet, or joined too
   *  often in a minute. */
  crowded: { code: 1013, reason: 'Too many joins from your network: try again soon.' },
  /** The accounts did not answer whose a ticket is. */
  signInDown: { code: 1013, reason: 'Sign-in is not answering: try again soon.' },
  /** The same account joined the room on another socket, which plays on. */
  elsewhere: { code: 4001, reason: 'You joined from another tab: reload this page to play here.' },
  /** A page built on another protocol: it reloads once to take the new one. */
  updated: { code: 4002, reason: 'The game was updated: reload the page.' },
  /** No hello in time, or a ticket the accounts did not take. */
  notSignedIn: { code: 4003, reason: 'The room could not check your sign-in: join again.' },
  unknownRoom: { code: 4004, reason: 'There is no such room: reload the page.' },
  /** A player who fell behind in new inputs for a while: the page joins again once its player plays. */
  away: { code: 4005, reason: 'You were away too long: play to join again.' },
  /** Alone, the room's thread or its WebAssembly did not load: a cache gone stale, or a build no longer served. */
  notLoaded: { code: 4006, reason: 'The game failed to load: check your connection, then reload.' },
  /** The player's run in the room came out otherwise than their page said its own did: the room's is the one that
   *  counts, so the page joins again at once and plays on from the file the room saved last. */
  disagreed: { code: 4007, reason: 'Your game fell out of step with the room: joining again.' },
} as const satisfies Record<string, Close>;
