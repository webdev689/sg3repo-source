/** How long it hangs, and how fast it gathers speed after, metres a second each second. */
const HANGS = 0.14,
  FALLS = 5.9;
/** When the roof of one `tall` metres high strikes the ground, seconds after it gave way. */
export const lands = (tall: number): number => HANGS + Math.sqrt((2 * tall) / FALLS);
/** How far a building `tall` metres high has sunk `age` seconds after it gave way, or null once it is all down. It
 *  hangs for a moment, then falls at three fifths of its weight, as what is under it holds it back. */
export function sunk(age: number, tall: number): number | null {
  const drop = 0.5 * FALLS * Math.max(0, age - HANGS) ** 2;
  return age < 0 || drop >= tall ? null : drop;
}
