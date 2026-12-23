// The deployed soldier's service record determines the portrait insignia.
import { C, type Painter } from './painter.ts';

import type { SoldierRank } from '../../../../shared/crew/serviceRank.ts';
export { rankForService, rankNames, type SoldierRank } from '../../../../shared/crew/serviceRank.ts';

// Anchor to the frame so the mark stays still as the soldier moves.
// The lower edge follows the portrait's six-pixel bevel.
export function drawRank(p: Painter, x: number, y: number, rank: SoldierRank) {
  const { box, line } = p;
  const top = y + 41;
  for (let j = 0; j < 19; j++) {
    const left = Math.max(0, j - 12);
    const right = 21 - Math.max(0, 4 - j);
    box(x + left, top + j, right - left, 1, C.ink);
    if (j > 0 && j < 18) box(x + left + 1, top + j, right - left - 2, 1, '#0d1926');
  }
  box(x + 1, top + 1, 15, 1, C.lip);
  line(x + 16, top + 1, x + 19, top + 4, C.lip);
  line(x + 1, top + 2, x + 1, top + 12, C.steel);
  line(x + 1, top + 12, x + 6, top + 17, C.steel);
  box(x + 6, top + 17, 14, 1, C.steel);

  if (rank === 0) {
    box(x + 6, top + 8, 10, 2, C.ice);
    box(x + 6, top + 10, 10, 1, C.blue);
    return;
  }
  // Trooper through Sergeant stack chevrons. Veteran carries a diamond below the pair.
  const lit = rank === 1 ? C.ice : '#ffe1a0';
  const mid = rank === 1 ? C.cloud : C.gold;
  const shade = rank === 1 ? '#455066' : '#815231';
  const rows = rank === 4 ? 2 : rank;
  const first = rank === 4 ? 3 : 9 - rows * 2;
  for (let j = 0; j < rows; j++) {
    const tip = top + first + 4 * j;
    for (let step = 0; step < 3; step++) {
      const left = x + 9 - 2 * step,
        right = x + 11 + 2 * step;
      const row = tip + step;
      box(left, row, 2, 1, lit);
      box(right, row, 2, 1, lit);
      box(left, row + 1, 2, 1, mid);
      box(right, row + 1, 2, 1, mid);
      box(left, row + 2, 2, 1, shade);
      box(right, row + 2, 2, 1, shade);
    }
  }
  if (rank === 4) {
    box(x + 10, top + 11, 2, 1, lit);
    box(x + 9, top + 12, 4, 1, lit);
    box(x + 8, top + 13, 6, 1, lit);
    box(x + 10, top + 13, 2, 1, C.ink);
    box(x + 9, top + 14, 4, 1, C.gold);
    box(x + 10, top + 15, 2, 1, C.amber);
  }
}
