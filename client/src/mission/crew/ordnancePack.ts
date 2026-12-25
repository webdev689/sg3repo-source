// The Ordnance Pack on a soldier's back, at the soldier's own scale, hung from the spine the rig solves. It has four
// lights, one for each refill left.
import { height, width } from './native.ts';

const { cos, floor, PI, round, sin, tan } = Math;

const texel = (hex: string) => {
  const rgb = parseInt(hex, 16);
  return (0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >> 16)) >>> 0;
};
const steel = '050911 101624 202937 354154 505e71 707f93 9ba7b7 c4cbd0'.split(' ').map(texel);
const [lit, dark, brass] = [texel('75edc0'), texel('1b2633'), texel('c39447')];

/** Draws it with `charges` refills left onto `px`, the soldier's picture facing `dir`: over the back from behind, and
 *  behind the soldier from in front. `joints` are the exposure's own, in 64ths of a pixel. */
export function ordnancePack(px: Uint32Array, head: Uint8Array, joints: Int16Array, dir: number, charges: number) {
  const joint = (i: number) => joints[i]! / 64;
  const yaw = (dir * PI) / 4;
  const [cy, sy] = [cos(yaw), sin(yaw)];
  const pitch = (joint(5) - joint(2)) / (joint(1) - joint(4));
  const spine = (i: number) => joint(i) * 0.42 + joint(3 + i) * 0.58;
  const [east, deep] = [spine(0), spine(2) - 6.6];
  const middle = width / 2 + cy * east + sy * deep;
  const top = round(spine(1) + 0.6 + (deep * cy - east * sy) * 0.175) - 10;
  const behind = dir > 2 && dir < 6;
  const put = (x: number, y: number, colour: number) => {
    const row = top + y;
    const column = round(middle + (10 - y) * tan(pitch) * sy * 0.8) + x;
    if (column < 0 || row < 0 || column >= width || row >= height) return;
    const at = row * width + column;
    if ((behind || !px[at]) && !head[at]) px[at] = colour;
  };
  // Across the back it is 17 wide and round the edge 8; turned a quarter, both are seen.
  const flat = dir % 4 === 0;
  const side = dir === 2 || dir === 6;
  const back = flat ? 17 : side ? 0 : 12;
  const edge = side ? 9 : flat ? 0 : 5;
  const wide = back + edge;
  const from = -(wide >> 1);
  const across = dir > 0 && dir < 4 ? (u: number) => from + u : (u: number) => -from - u;
  for (let y = 3; y < 21; y++) {
    const trim = y === 3 || y === 20 ? 2 : y === 4 || y === 19 ? 1 : 0;
    for (let u = trim; u < wide - trim; u++) {
      const line = y === 3 || y === 20 || u === trim || u === wide - 1 - trim || (back && edge && u === back);
      const shade = u > back || !back ? (y < 6 ? 4 : y < 15 ? 2 : 1) : u === 1 ? 5 : y === 4 ? 6 : y < 7 ? 4 : 3;
      put(across(u), y, steel[line ? 0 : shade]!);
    }
  }
  // The handle to carry it by.
  const grip = back ? floor(back / 2) - 3 : 2;
  const long = back ? 6 : 4;
  for (let i = 0; i <= long; i++) {
    const end = i === 0 || i === long;
    put(across(grip + i), 0, steel[0]!);
    put(across(grip + i), 1, steel[end ? 0 : 5]!);
    if (end) put(across(grip + i), 2, steel[0]!);
    else if (i === 1 || i === long - 1) put(across(grip + i), 2, steel[4]!);
  }
  // Four cells, and the light of each.
  const cell = back > 14 ? 6 : 4;
  for (let i = 0; back && i < 4; i++) {
    const [u, y] = [(back > 14 ? 2 : 1) + (i % 2) * (cell + 1), 7 + (i >> 1) * 6];
    for (let j = 0; j < 5; j++)
      for (let k = 0; k < cell; k++)
        put(across(u + k), y + j, steel[j === 0 ? 5 : k === 0 || j === 4 || k === cell - 1 ? 0 : 1]!);
    for (const k of [1, 2]) put(across(u + k + (cell > 5 ? 1 : 0)), y + 2, i < charges ? lit : dark);
  }
  if (!edge) return;
  // The vents down its edge, and the hose's brass fitting.
  const vent = across(back + (edge >> 1));
  for (const y of [8, 9, 14, 15]) for (const i of [-1, 0, 1]) put(vent + i, y, steel[y % 2 ? 1 : 5]!);
  for (const i of [0, 1]) put(vent + i, 17, brass);
}
