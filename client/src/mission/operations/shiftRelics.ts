// One object beside each place's trace of the one who stayed: the fitter's fuses, the telephone the call came in on,
// and a child's height kept on a board.
import type { Site } from './expeditionPlan.ts';
import { black, copper, dark, iron, steel } from '../wreck/kit.ts';
import { bone, brass, plate } from '../wreck/insignia.ts';
import { amber, pair, type Kit } from './shiftKit.ts';

const ink = '#1c3343';
const lead = '#b5442c';
const wood = '#9a6740';
const low = 1.1;

function measure({ block, bar }: Kit) {
  block(0, (low + 2.28) / 2, 0.174, 0.365, 2.28 - low, 0.166, wood);
  block(-0.15, (low + 2.28) / 2, 0.266, 0.058, 2.28 - low, 0.019, '#27648c');
  for (const y of [low + 0.068, 2.21]) {
    block(0, y, 0.283, 0.47, 0.059, 0.058, steel);
    for (const sign of pair) bar([sign * 0.196, y, 0.311], [sign * 0.196, y, 0.32], 0.019, black, 6);
  }
  for (let i = 0; i < 4; i++) {
    const y = [1.28, 1.515, 1.72, 1.878][i]!;
    const tint = i === 3 ? lead : ink;
    bar([-0.116, y, 0.26], [0.084 + 0.023 * (i % 2), y + 0.015, 0.26], 0.012, tint);
    for (let j = 0; j <= i; j++) block(-0.091 + 0.037 * j, y + 0.047, 0.26, 0.012, 0.038, 0.011, tint, 0, 0.09);
  }
  block(0.086, 2.275, 0.2, 0.116, 0.032, 0.117, '#d1a167', 0, 0.15);
  block(-0.044, 1.995, 0.281, 0.29, 0.103, 0.028, bone, 0, -0.12);
  block(0.034, 1.983, 0.3, 0.062, 0.063, 0.019, lead);
}

function handset({ bar, block }: Kit) {
  block(0, 1.71, 0.159, 0.564, 1.107, 0.143, iron);
  for (const side of pair) {
    const y = 1.71 + side * 0.375;
    block(-0.1, y, 0.233, 0.281, 0.115, 0.094, steel);
    bar([-0.096, y, 0.24], [-0.096, y, 0.358], 0.127, copper, 8);
    bar([-0.096, y, 0.355], [-0.096, y, 0.375], 0.097, black, 8);
    for (let i = -1; i <= 1; i++) block(-0.096, y + i * 0.036, 0.378, 0.099, 0.011, 0.008, plate);
  }
  bar([-0.096, 1.39, 0.303], [-0.096, 2.04, 0.303], 0.071, copper, 6);
  for (let i = 0; i < 6; i++) block(0.15, 1.44 + i * 0.106, 0.243, 0.104, 0.058, 0.024, i === 2 ? amber : dark);
  let x = -0.096,
    y = 1.23;
  for (let i = 1; i <= 12; i++) {
    const a = i / 12;
    const next = -0.096 + 0.27 * a,
      down = 1.23 - 0.34 * Math.sin(Math.PI * a);
    bar([x, y, 0.269], [next, down, 0.269], 0.018, black, 5);
    x = next;
    y = down;
  }
  block(0.169, 1.202, 0.255, 0.061, 0.112, 0.047, brass);
}

function tin({ block, bar }: Kit) {
  block(0, 1.64, 0.16, 0.635, 0.704, 0.18, iron);
  block(0, 1.64, 0.261, 0.573, 0.648, 0.037, black);
  for (let i = 0; i < 9; i++) {
    const x = ((i % 3) - 1) * 0.178,
      y = 1.435 + Math.floor(i / 3) * 0.203;
    for (const side of pair) {
      const u = x + 0.032 * side;
      bar([u, y, 0.277], [u, y, 0.356], 0.023, copper, 5);
      bar([u, y, 0.349], [u, y, 0.371], 0.029, amber, 7);
    }
    block(x, y - 0.061, 0.29, 0.112, 0.02, 0.017, plate);
  }
}

export function remnant(kit: Kit, site: Site) {
  const { block } = kit;
  block(0, 1.58, 0.062, 0.696, 1.8, 0.122, dark);
  for (const side of pair) block(0.332 * side, 1.58, 0.127, 0.031, 1.8, 0.046, steel);
  if (site === 'wreck') tin(kit);
  else if (site === 'cave') handset(kit);
  else measure(kit);
}
