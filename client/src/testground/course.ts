// The testground's course, north of where the figure starts on an open field: steps to walk up, a wall to vault, a
// block to mantle onto, one too high to mantle, and a row of crates. It is the walker's own course, which the room
// steps every body on, written out for the page by `cargo xtask schema`.

export { COURSE, START, START_FACING } from '../../../generated/messages/ts/walkerCourse.ts';

/** How far the field runs each way from the course's middle, metres: wider than the far plane sees. */
export const FIELD = 400;
