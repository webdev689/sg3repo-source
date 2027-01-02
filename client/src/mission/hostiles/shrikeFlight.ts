/** The wing clock before the renderer folds it into a single stroke. The offset keeps a flock out of step. */
export const shrikeBeats = (age: number, id: number) => age / 0.22 + id * 0.618;
