import { C, type Painter } from '../mission/arms/painter.ts';
import { atelierTarget, messTarget, galleryTarget, memorialTarget } from './courtDirectory.ts';
import { marks, finish } from '../platform/marketSigns.ts';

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

function shard({ box, bevel, dot }: Painter) {
  const [base, mid, edge, light] = finish.atelier;
  bevel(1, 0, 22, 24, 6, C.ink, base);
  bevel(3, 2, 18, 20, 4, edge, mid);
  for (const [row, bits] of marks.atelier.entries()) {
    for (let col = 0; col < 11; col++)
      if (bits & (1 << col)) {
        const x = 1 + col * 2,
          y = 1 + row * 2;
        box(x, y, 2, 2, row > 6 ? C.teal : light);
        dot(x, y, row > 6 ? light : C.ice);
      }
  }
}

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

export function citySymbol(pen: Painter, target: number) {
  if (target === atelierTarget) shard(pen);
  else if (target === 4 || target === memorialTarget) memorial(pen);
  else if (target === 5 || target === galleryTarget) binoculars(pen);
  else if (target === messTarget) {
    pen.bevel(2, 9, 16, 12, 3, C.ink, C.steel);
    pen.box(4, 10, 12, 2, C.ice);
    pen.box(4, 13, 10, 5, C.lip);
    pen.box(17, 10, 5, 2, C.amber);
    pen.box(20, 11, 2, 5, C.amber);
    pen.box(17, 15, 4, 2, C.amber);
    for (const x of [5, 9, 13]) pen.line(x, 6, x + 2, 2, C.gold);
  } else chart(pen);
}
