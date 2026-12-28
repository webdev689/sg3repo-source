// The five difficulties a mission is played at, by the names the design gives them.
export const difficulties = ['Easy', 'Normal', 'Hard', 'Brutal', 'Grim'] as const;
/** Seconds the way out takes to arrive at each: the design's. */
export const arrivals = [30, 45, 60, 90, 120] as const;
/** The revives a squad shares on each kind of mission, as the rules give them (`REVIVES`). */
export const revives = {
  expedition: [5, 4, 4, 3, 3],
  open: [5, 4, 4, 3, 3],
  hold: [3, 3, 2, 2, 2],
  conquest: [5, 4, 4, 3, 3],
} as const;
