// Which of the forge's pictures of a figure shows: the view by the turn between where the figure faces and where the
// eye stands, and the frame of a looping move by the time it has played, at the pace its feet keep to the ground.

/** The forge draws every figure at 62 pixels a metre. */
export const PIXELS_PER_METRE = 62;

/** The compass bearing from one point to another, radians: 0 north (-y), a quarter turn east (+x). */
export const bearing = (fromX: number, fromY: number, toX: number, toY: number): number =>
  Math.atan2(toX - fromX, fromY - toY);

/** Which of the forge's eight views of a figure facing `facing` at (`x`, `y`) an eye at (`eyeX`, `eyeY`) sees:
 *  facing the eye, 0, its front; turned to the eye's left, the views count up to 4, its back, and on round its other
 *  side to 7. Each side is drawn as it is, so what hangs on one side stays there. */
export function viewOf(facing: number, x: number, y: number, eyeX: number, eyeY: number): number {
  const turned = facing - bearing(x, y, eyeX, eyeY);
  return ((Math.round(turned / (Math.PI / 4)) % 8) + 8) % 8;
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
