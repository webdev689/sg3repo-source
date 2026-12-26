import { C, type Painter } from '../mission/arms/painter.ts';
import type { ItemArt } from '../platform/loot.ts';
import { counters, type MarketId } from '../platform/market.ts';

function chart({ box, dot, line, bevel }: Painter) {
  // Brass-edged folded survey chart. The road crosses both creases.
  for (let col = 0; col < 21; col++) {
    const x = col + 1;
    const y = 5 - Math.round(Math.abs(((col + 7) % 14) - 7) * 0.42);
    const back = col >= 7 && col < 14;
    box(x, y, 1, 17, C.ink);
    if (!col || col === 20) continue;
    box(x, y + 1, 1, 14, back ? '#365262' : '#55798a');
    dot(x, y + 1, back ? C.amber : C.hot);
    dot(x, y + 2, back ? '#786047' : C.gold);
    dot(x, y + 14, back ? C.amber : C.gold);
    dot(x, y + 15, '#715236');
  }
  box(7, 4, 1, 14, '#97b6b5');
  box(8, 3, 1, 15, '#213849');
  box(15, 6, 1, 14, '#263d51');
  box(16, 6, 1, 14, '#749997');
  line(3, 10, 6, 7, '#8aaba8');
  line(3, 13, 6, 10, '#3c5969');
  line(9, 6, 12, 8, '#54787f');
  line(17, 16, 19, 14, '#8caeac');
  box(3, 15, 3, 3, C.ink);
  dot(4, 16, C.teal);
  for (const [x, y] of [
    [6, 14],
    [8, 13],
    [10, 14],
    [12, 15],
    [14, 14],
    [15, 12],
  ] as const) {
    box(x, y + 1, 2, 1, C.night);
    box(x, y, 2, 1, C.hot);
  }
  // Red enamel location pin with a warm reflection and a dark core.
  bevel(13, 1, 10, 9, 3, C.ink, '#a42f30');
  for (let i = 0; i < 4; i++) {
    box(14 + i, 8 + i, 8 - i * 2, 1, C.ink);
    box(15 + i, 8 + i, 6 - i * 2, 1, C.blood);
  }
  bevel(14, 2, 8, 6, 2, C.blood, C.blood);
  box(16, 2, 4, 1, '#ffaf81');
  box(15, 3, 1, 2, C.hot);
  box(16, 4, 4, 3, C.ink);
  box(17, 4, 2, 2, C.hot);
}

// The Armory's shell-over-anvil sign, with a copper jacket and a stepped steel foot.
function armory({ box, dot, bevel }: Painter) {
  bevel(9, 0, 7, 13, 3, C.ink, C.amber);
  box(11, 2, 3, 4, '#d27845');
  box(11, 3, 1, 3, '#ffbf78');
  box(10, 6, 5, 1, '#693d26');
  box(10, 7, 5, 4, C.gold);
  box(11, 7, 1, 4, C.hot);
  box(14, 7, 1, 4, C.amber);
  for (const x of [5, 17]) {
    box(x, 6, 2, 5, C.ink);
    box(x, 7, 1, 3, C.amber);
    dot(x, 6, C.gold);
  }
  bevel(3, 18, 18, 5, 2, C.ink, C.steel);
  box(5, 19, 14, 1, C.blue);
  box(6, 20, 11, 1, C.lip);
  box(5, 21, 4, 1, C.amber);
  box(15, 21, 4, 1, C.amber);
  for (let i = 0; i < 6; i++) {
    box(1 + i, 12 + i, 21 - i * 2, 1, C.ink);
    box(2 + i, 12 + i, 19 - i * 2, 1, i < 2 ? C.blue : C.lip);
    box(5 + i, 12 + i, 3, 1, C.steel);
    dot(2 + i, 12 + i, C.cloud);
  }
  box(7, 10, 16, 4, C.ink);
  box(8, 11, 14, 1, C.ice);
  box(8, 12, 14, 1, '#8397ab');
  box(1, 11, 6, 1, C.ink);
  box(2, 12, 5, 1, C.ice);
  box(9, 14, 10, 1, C.steel);
  box(10, 14, 4, 1, C.gold);
  box(8, 18, 8, 1, C.steel);
  box(9, 18, 2, 1, C.lip);
}

// The pawnbroker's brass balance and pair of suspended trays.
function balance({ box, bevel, line, dot }: Painter) {
  bevel(5, 18, 14, 5, 2, C.ink, C.amber);
  box(7, 19, 10, 1, C.hot);
  box(9, 4, 6, 15, C.ink);
  box(10, 5, 4, 13, C.amber);
  box(10, 5, 1, 12, C.hot);
  bevel(2, 3, 20, 5, 2, C.ink, C.amber);
  box(4, 4, 16, 1, C.gold);
  for (const x of [5, 18]) {
    for (const direction of [-1, 1]) {
      line(x, 7, x + direction * 4, 13, C.ink);
      line(x, 7, x + direction * 3, 13, C.steel);
    }
    bevel(x - 5, 12, 11, 5, 2, C.ink, C.blue);
    box(x - 4, 13, 9, 1, C.ice);
    box(x - 3, 14, 6, 1, C.steel);
  }
  bevel(9, 1, 6, 7, 2, C.ink, C.gold);
  box(11, 3, 2, 3, C.night);
  dot(11, 3, C.hot);
}

// Latches and an orange warning stripe identify bonded goods from the Black Market.
function locker({ box, bevel, line }: Painter) {
  bevel(7, 2, 10, 8, 2, C.ink, C.steel);
  box(9, 5, 6, 3, C.night);
  bevel(1, 6, 22, 16, 3, C.ink, '#713338');
  box(2, 8, 20, 3, '#ba4c35');
  box(2, 10, 20, 1, C.ink);
  box(4, 7, 16, 1, C.hot);
  for (const x of [3, 17]) {
    bevel(x, 8, 4, 11, 1, C.ink, C.steel);
    box(x + 1, 10, 2, 2, C.gold);
    box(x + 1, 13, 2, 2, C.lip);
  }
  box(7, 13, 10, 6, C.night);
  for (const x of [8, 11, 14]) line(x, 17, x + 2, 14, C.amber);
}

// Central square is marked by the suspended solar memorial on the approach from Arrivals.
function memorial({ box, circle, line, dot, bevel }: Painter) {
  bevel(2, 19, 20, 4, 2, C.ink, C.steel);
  box(4, 20, 16, 1, C.blue);
  box(8, 21, 8, 1, C.amber);
  for (const mirrored of [false, true]) {
    const mirrorX = (x: number) => (mirrored ? 23 - x : x);
    const from = mirrorX(4),
      to = mirrorX(8);
    for (let i = -2; i <= 2; i++) {
      const tint = [C.ink, C.gold, C.amber, '#6c492f', C.ink][i + 2]!;
      line(from + i, 9, to + i, 2, tint);
      line(from + i, 10, to + i, 18, tint);
    }
    bevel(from - 2, 7, 5, 7, 1, C.ink, C.lip);
    box(from - 1, 8, 2, 4, C.amber);
    box(from - 1, 8, 1, 2, C.hot);
    dot(from, 12, C.gold);
  }
  bevel(7, 1, 10, 5, 2, C.ink, C.steel);
  box(9, 2, 6, 1, C.cloud);
  box(10, 4, 4, 1, C.gold);
  box(6, 17, 12, 3, C.ink);
  box(7, 18, 10, 1, C.gold);
  line(11, 5, 11, 16, '#ed8c44');
  box(5, 10, 14, 1, C.amber);
  circle(11, 10, 5, '#9d4a25');
  circle(11, 10, 4, '#ea8c34');
  circle(11, 10, 3, C.gold);
  circle(11, 10, 2, C.hot);
  box(10, 9, 4, 3, '#fffdee');
  box(8, 10, 8, 1, C.hot);
}

function binoculars({ box, bevel, line, dot }: Painter) {
  bevel(5, 5, 14, 10, 3, C.ink, C.steel);
  box(6, 7, 12, 2, C.blue);
  bevel(9, 7, 6, 8, 2, C.ink, C.lip);
  box(11, 8, 2, 5, C.cloud);
  box(10, 10, 4, 2, C.steel);
  for (const x of [0, 13]) {
    const inset = x ? 0 : 2;
    bevel(x + inset + 1, 2, 7, 6, 1, C.ink, C.steel);
    box(x + inset + 2, 3, 5, 1, C.blue);
    bevel(x + inset, 6, 9, 10, 2, C.ink, C.lip);
    box(x + inset + 1, 7, 3, 6, C.blue);
    box(x + inset + 1, 8, 7, 1, C.gold);
    box(x + inset + 2, 10, 5, 1, C.steel);
    bevel(x, 11, 11, 11, 3, C.ink, C.blue);
    bevel(x + 1, 12, 9, 9, 3, C.lip, C.ink);
    bevel(x + 2, 13, 7, 7, 2, C.night, '#256079');
    box(x + 3, 15, 5, 3, '#338d9f');
    line(x + 3, 16, x + 5, 14, C.teal);
    box(x + 4, 14, 2, 1, C.ice);
    dot(x + 3, 15, C.ice);
    box(x + 4, 18, 3, 1, '#163949');
    dot(x + 7, 17, '#6bddda');
  }
}

/** The shops whose sign is an item they sell. */
const wares: Partial<Record<MarketId, ItemArt>> = { convenience: 'medkit' };
export const cityItem = (target: number): ItemArt | undefined => wares[counters[target - 6]!];

export function citySymbol(pen: Painter, target: number) {
  const shop = counters[target - 6];
  if (shop === 'armory') armory(pen);
  else if (shop === 'tailor') balance(pen);
  else if (shop === 'black') locker(pen);
  else if (target === 4) memorial(pen);
  else if (target === 5) binoculars(pen);
  else chart(pen);
}
