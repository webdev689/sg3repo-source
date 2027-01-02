// What a body is born with (`Nature` in `crates/mind`). None of it is learned, and it never changes: two who live
// through the same still make something else of it.

export interface Nature {
  /** How much harm, gain and how its own fare matter to it. */
  readonly needs: readonly [harm: number, gain: number, kin: number];
  /** How unsure it is of what it has never met. */
  readonly open: number;
  /** How fast an old certainty goes soft, with a night. */
  readonly drift: number;
  /** How much what comes after counts beside what comes now. */
  readonly sight: number;
  /** How much it likes to find out. */
  readonly wonder: number;
  /** How much it stays at what it is doing. */
  readonly habit: number;
}

/** Nobody in particular. */
export const PLAIN: Nature = {
  needs: [-1, 1, 0.6],
  open: 0.1,
  drift: 0.15,
  sight: 0.7,
  wonder: 0.3,
  habit: 0.005,
};

/** A nature as the rules read it: whole numbers in base 36, a dot after each. */
export function natureText({ needs, open, drift, sight, wonder, habit }: Nature): string {
  const whole = (value: number, scale: number) => Math.round(value * scale).toString(36) + '.';
  return (
    needs.map((need) => whole(need, 1e3)).join('') +
    [open, drift, sight, wonder, habit].map((part) => whole(part, 1e5)).join('')
  );
}
