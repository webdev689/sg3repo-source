// Which of the forge's pictures of a figure shows: the view by the turn between where the figure faces and where the
// eye stands, and the frame of a looping move by the time it has played, at the pace its feet keep to the ground.

/** The forge's five views of a figure, 0 the front round to 4 the back, for each of the 8 turns between the figure's
 *  facing and the eye: the turns past the back are the views of the other side, drawn mirrored. */
const VIEW_OF_TURN = [0, 1, 2, 3, 4, 3, 2, 1] as const;
export const VIEWS = 5;

/** The forge draws every figure at 62 pixels a metre. */
export const PIXELS_PER_METRE = 62;

/** The compass bearing from one point to another, radians: 0 north (-y), a quarter turn east (+x). */
export const bearing = (fromX: number, fromY: number, toX: number, toY: number): number =>
  Math.atan2(toX - fromX, fromY - toY);

/** The view a figure facing `facing` at (`x`, `y`) shows an eye at (`eyeX`, `eyeY`), and whether it is drawn
 *  mirrored: facing the eye it shows its front; turned to the eye's left, the views count up to its back. */
export function viewOf(facing: number, x: number, y: number, eyeX: number, eyeY: number) {
  const turned = facing - bearing(x, y, eyeX, eyeY);
  const turn = ((Math.round(turned / (Math.PI / 4)) % 8) + 8) % 8;
  return { view: VIEW_OF_TURN[turn] ?? 0, mirrored: turn > 4 };
}

/** The walk and the run the forge's walking and running frames are drawn for, metres a second (the walker's full
 *  paces), and how long a walking frame lasts at a full walk; a running one lasts half as long. */
export const FULL_WALK = 4.43;
export const FULL_RUN = 7.59;
export const WALK_FRAME_SECONDS = 0.25;

/** How long a frame `seconds` long at the full pace `full` lasts at `speed`: as much longer as the pace is slower, so
 *  the feet keep to the ground, and never shorter. A pace not known (0) steps at the full one. */
const paced = (speed: number, full: number, seconds: number): number =>
  speed > 0 ? seconds * Math.max(1, full / speed) : seconds;
export const walkFrameSeconds = (speed: number): number => paced(speed, FULL_WALK, WALK_FRAME_SECONDS);
export const runFrameSeconds = (speed: number): number => paced(speed, FULL_RUN, WALK_FRAME_SECONDS / 2);

/** A figure's looping moves played on by the time passed: a loop that slows or quickens, or gives way to another
 *  (a walk to a run), goes on from where it is, so its stride never jumps, where a frame read off a clock would. */
export class Loop {
  private phase = 0;

  /** The frame of a loop `frames` long, `seconds` after the last asked, each frame `frameSeconds` long. */
  frame(frames: number, seconds: number, frameSeconds: number): number {
    this.phase += Math.max(0, seconds) / Math.max(frameSeconds, 0.01);
    return frames > 0 ? Math.floor(this.phase) % frames : 0;
  }
}
