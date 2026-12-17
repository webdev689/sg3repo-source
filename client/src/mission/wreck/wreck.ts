// A stand-in until the wreck's port lands, which replaces this file whole: only `DeepReach`, copied from ChatGPT's
// `wreck/wreck.js` so Raum builds and is tested without it.

const colors = Object.freeze({
  abyss: '#172536',
  plate: '#30485a',
  verdigris: '#619e9e',
  bone: '#d9ceb0',
  brass: '#ad8556',
});
function mark(line: (x: number, y: number, u: number, v: number, r: number, c: string) => void): void {
  for (const s of [-1, 1]) {
    line(s * 0.21, 0.72, s * 0.73, 0.43, 0.14, colors.bone);
    line(s * 0.73, 0.45, s * 0.73, -0.21, 0.14, colors.bone);
    line(s * 0.73, -0.19, s * 0.37, -0.42, 0.14, colors.bone);
    line(s * 0.32, -0.21, 0, -0.84, 0.14, colors.bone);
  }
  line(0, 0.94, 0, 0.35, 0.14, colors.brass);
  line(0, -0.12, 0, -0.84, 0.14, colors.brass);
}
/** The Deep Reach's five colours and its insignia, stroke by stroke on a 2×2 square about the origin, +y up. */
export const DeepReach = Object.freeze({ colors, mark });
