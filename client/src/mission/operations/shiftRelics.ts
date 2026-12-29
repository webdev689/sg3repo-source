// These objects sit beside the drawing. The same marks can be seen before a
// return visit supplies their written context. Nothing here is an extra pickup.
import type { ExpeditionPlan } from './expeditionPlan.ts';
import { black, copper, dark, iron, steel } from '../wreck/kit.ts';
import { bone, brass, plate } from '../wreck/insignia.ts';
import { amber, enamel, pair, type Kit } from './shiftKit.ts';

const ink = '#1c3343';
const lead = '#b5442c';
const wood = '#9a6740';

function measure({ block, bar }: Kit, short: boolean) {
  // The same offset between the marks on the gatepost and on the mailed board.
  const low = short ? 1.1 : 0.58;
  block(0, (low + 2.28) / 2, 0.174, 0.365, 2.28 - low, 0.166, wood);
  block(-0.15, (low + 2.28) / 2, 0.266, 0.058, 2.28 - low, 0.019, '#27648c');
  for (const edge of pair) {
    const y = edge < 0 ? low + 0.068 : 2.21;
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
  if (short) {
    block(-0.044, 1.995, 0.281, 0.29, 0.103, 0.028, bone, 0, -0.12);
    block(0.034, 1.983, 0.3, 0.062, 0.063, 0.019, lead);
  } else {
    block(0, 0.865, 0.278, 0.426, 0.18, 0.052, ink);
    bar([0.193, 0.78, 0.292], [0.193, 0.95, 0.292], 0.052, brass, 7);
  }
}

function handset({ bar, block }: Kit, mine: boolean) {
  const tint = mine ? copper : '#628e86';
  block(0, 1.71, 0.159, 0.564, 1.107, 0.143, iron);
  for (const side of pair) {
    const y = 1.71 + side * 0.375;
    block(-0.1, y, 0.233, 0.281, 0.115, 0.094, steel);
    bar([-0.096, y, 0.24], [-0.096, y, 0.358], 0.127, tint, 8);
    bar([-0.096, y, 0.355], [-0.096, y, 0.375], 0.097, black, 8);
    for (let i = -1; i <= 1; i++) block(-0.096, y + i * 0.036, 0.378, 0.099, 0.011, 0.008, plate);
  }
  bar([-0.096, 1.39, 0.303], [-0.096, 2.04, 0.303], 0.071, tint, 6);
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

function cup({ block, bar }: Kit) {
  for (const side of pair) {
    block(0.265 * side, 1.54, 0.17, 0.072, 0.851, 0.12, steel);
    bar([-0.318, 1.54 + side * 0.36, 0.225], [0.318, 1.54 + side * 0.36, 0.225], 0.039, copper, 6);
  }
  bar([0, 1.904, 0.233], [0, 1.646, 0.29], 0.017, brass);
  bar([0, 1.646, 0.29], [-0.115, 1.59, 0.286], 0.025, bone);
  bar([-0.115, 1.59, 0.286], [-0.115, 1.409, 0.286], 0.023, bone);
  bar([-0.115, 1.409, 0.286], [0, 1.409, 0.286], 0.021, bone);
  bar([0.067, 1.319, 0.286], [0.067, 1.637, 0.286], 0.131, bone, 10);
  bar([0.067, 1.631, 0.286], [0.067, 1.669, 0.286], 0.146, '#42718b', 10);
  bar([0.067, 1.667, 0.286], [0.067, 1.674, 0.286], 0.118, black, 10);
  block(0.041, 1.49, 0.418, 0.055, 0.036, 0.019, '#734b33', 0, 0.23);
}

function spare({ block, bar, panel }: Kit) {
  block(0, 1.549, 0.168, 0.522, 0.812, 0.187, dark);
  for (const side of pair) {
    bar([0.133 * side, 1.887, 0.175], [0.133 * side, 2.082, 0.175], 0.06, side < 0 ? lead : ink, 7);
    block(0, 1.56 + side * 0.28, 0.272, 0.536, 0.07, 0.041, copper);
  }
  panel(enamel('07', amber), 0, 1.542, 0.281, 0.353, 0.22);
  for (let i = -1; i <= 1; i++) block(0.11 * i, 1.343, 0.27, 0.072, 0.021, 0.02, i === 0 ? black : brass);
}

function wrappers({ block, bar }: Kit) {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.104,
      y = 1.819 - 0.234 * i,
      z = 0.213 + i * 0.023;
    block(x, y, z, 0.384, 0.415, 0.016, i === 2 ? bone : '#af986b', 0, (1 - i) * 0.052);
    for (let j = 0; j < 4; j++) {
      block(x - 0.142, y + 0.088 - j * 0.054, z + 0.012, 0.022, 0.025, 0.008, ink);
      block(x - 0.007, y + 0.088 - j * 0.054, z + 0.012, 0.195 - (j % 3) * 0.022, 0.013, 0.008, j === 2 ? lead : ink);
    }
    bar([x + 0.09, y + 0.134, z + 0.009], [x + 0.09, y + 0.134, z + 0.017], 0.034, '#63703b', 7);
    block(x - 0.055, y + 0.184, z + 0.032, 0.131, 0.04, 0.034, steel, 0, -0.14);
  }
}

function watch({ block, bar }: Kit) {
  block(0, 1.615, 0.179, 0.202, 1.045, 0.082, '#523321');
  for (const side of pair) block(0, 1.615 + side * 0.369, 0.217, 0.282, 0.07, 0.066, brass);
  bar([0, 1.615, 0.201], [0, 1.615, 0.29], 0.273, brass, 12);
  bar([0, 1.615, 0.291], [0, 1.615, 0.316], 0.227, bone, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    bar(
      [Math.sin(a) * 0.173, 1.615 + Math.cos(a) * 0.173, 0.319],
      [Math.sin(a) * 0.205, 1.615 + Math.cos(a) * 0.205, 0.319],
      0.009,
      ink,
    );
  }
  bar([0, 1.615, 0.326], [0.174, 1.652, 0.326], 0.011, ink);
  bar([0, 1.615, 0.326], [0.091, 1.544, 0.326], 0.014, black);
  bar([-0.045, 1.611, 0.348], [0.233, 1.668, 0.348], 0.009, lead);
  bar([-0.191, 1.47, 0.338], [-0.058, 1.579, 0.338], 0.005, steel);
  bar([-0.058, 1.579, 0.338], [-0.12, 1.791, 0.338], 0.005, steel);
}

export function remnant(kit: Kit, plan: Pick<ExpeditionPlan, 'variant' | 'site'>) {
  const { site, variant } = plan;
  const { block } = kit;
  block(0, 1.58, 0.062, 0.696, 1.8, 0.122, dark);
  for (const side of pair) block(0.332 * side, 1.58, 0.127, 0.031, 1.8, 0.046, steel);
  if (site === 'wreck') {
    if (variant === 0) measure(kit, false);
    else if (variant === 1) handset(kit, false);
    else tin(kit);
  } else if (site === 'cave') {
    if (variant === 0) cup(kit);
    else if (variant === 1) spare(kit);
    else handset(kit, true);
  } else if (variant === 0) measure(kit, true);
  else if (variant === 1) wrappers(kit);
  else watch(kit);
}
