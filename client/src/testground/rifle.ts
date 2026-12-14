// The rifle as it shows: combat fires it (one shot a click, each shot's first frames running round after the last's
// while clicks keep coming, the magazine changing as the last round goes or on the reload key), and the page shows its
// shot's frame, its reload's frame and the rounds left. The shot kicks the first person's view up on a spring.
import { PLACEHOLDER_ROUNDS, RELOAD_FRAMES } from '../../../generated/messages/ts/combatLayout.ts';
import type { ArmsReading } from '../rules/combat.ts';

/** The rifle as the figure shows it: its shot's frames playing, and the frame the first person shows (0 at rest); how
 *  far through its reload, 0 to 1, and the reload's frame, each null outside it; and the rounds left in the magazine,
 *  as its counter shows them, a new magazine's once its change is done. */
export interface RifleView {
  readonly firing: boolean;
  readonly frame: number;
  readonly reloading: number | null;
  readonly changeFrame: number | null;
  readonly rounds: number;
}

/** How the rifle of `arms` shows. */
export function rifleOf({ rifle }: ArmsReading): RifleView {
  const { firing, frame, reloading, spent } = rifle;
  const changeFrame = reloading === null ? null : Math.min(RELOAD_FRAMES - 1, Math.floor(reloading * RELOAD_FRAMES));
  return { firing, frame, reloading, changeFrame, rounds: PLACEHOLDER_ROUNDS - spent };
}

/** The spring of a shot's kick: how stiff and how damped, and the longest step it is moved over. */
const SPRING = { stiff: 400, damp: 36, step: 0.004 } as const;

/** A shot's kick: the view's pictures up by the kick as the shot leaves, riding back down; a second kick stacks. */
export class Recoil {
  private rise = 0;
  private speed = 0;

  punch(amount: number): void {
    this.rise += amount;
  }

  /** The rise in design pixels after `seconds`. */
  step(seconds: number): number {
    const tick = Math.max(0, seconds);
    const count = Math.max(1, Math.ceil(tick / SPRING.step));
    for (let index = 0; index < count; index++) {
      this.speed += (-SPRING.stiff * this.rise - SPRING.damp * this.speed) * (tick / count);
      this.rise += this.speed * (tick / count);
    }
    return this.rise;
  }
}

/** The third person's rifle shot, the forge's frames by the first person's six: aimed, the shot and its kick going
 *  round while clicks keep coming, settled, then aimed again. */
export const SHOT_FRAMES = [1, 2, 3, 4, 4, 1] as const;
