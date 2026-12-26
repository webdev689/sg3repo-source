import {
  accent,
  black,
  dark,
  iron,
  steel,
  rim,
  light,
  glass,
  lens,
  ochre,
  brass,
  ember,
  blaze,
  flame,
  white,
  type Plate,
} from './ordnancePlate.ts';

function burst({ panel, box, line }: Plate, x: number, y: number, size: number) {
  const high = Math.round(size * 0.75);
  panel(
    ember,
    x - size,
    y,
    x - size + 5,
    y - 2,
    x - size + 1,
    y - high,
    x - 3,
    y - 4,
    x,
    y - high - 2,
    x + 3,
    y - 4,
    x + size - 1,
    y - high,
    x + size - 5,
    y - 2,
    x + size,
    y,
  );
  panel(blaze, x - size + 2, y - 1, x - 3, y - 3, x, y - high, x + 3, y - 3, x + size - 2, y - 1);
  box(x - size + 1, y, 2 * size - 1, 1, brass);
  line(x - 5, y - 1, x + 5, y - 1, flame);
  line(x, y - 5, x, y - 1, white);
  box(x - 2, y - 3, 5, 3, white);
  box(x - 4, y, 9, 1, flame);
}

export function artillery(pen: Plate) {
  const { panel, box, line, plate, small } = pen;
  panel(steel, 17, 4, 26, 9, 36, 4, 35, 11, 27, 15, 18, 11);
  box(25, 4, 4, 10, dark);
  for (const x of [17, 33]) {
    box(x, 4, 3, 7, brass);
    box(x, 4, 3, 2, accent);
    line(x, 4, x, 10, iron);
  }
  panel(iron, 22, 10, 31, 10, 34, 17, 34, 22, 30, 29, 27, 32, 23, 29, 19, 22, 19, 17);
  panel(steel, 22, 10, 25, 10, 24, 26, 22, 26, 20, 21, 20, 17);
  line(22, 12, 20, 18, rim);
  line(30, 12, 32, 17, dark);
  box(25, 11, 3, 6, steel);
  box(29, 13, 2, 3, blaze);
  plate(18, 19, 18, 6, brass, accent, ochre);
  box(21, 20, 4, 3, accent);
  box(22, 20, 1, 3, white);
  box(26, 27, 4, 2, dark);
  line(23, 28, 27, 31, rim);
  for (const x of [10, 42]) {
    box(x, 12, 2, 9, iron);
    box(x, 18, 2, 5, rim);
    box(x + (x === 10 ? 3 : -2), 23, 1, 4, accent);
  }
  burst(pen, 27, 42, 15);
  small.box(5, 6, 6, 1, accent);
  small.dot(6, 6, white);
  small.box(5, 4, 6, 2, iron);
  small.box(5, 4, 2, 2, steel);
  small.dot(9, 4, blaze);
  small.box(7, 8, 2, 1, steel);
  for (const x of [3, 12]) small.box(x, 3, 1, 5, '');
  for (const x of [2, 13]) {
    small.box(x, 3, 1, 4, steel);
    small.dot(x, 6, rim);
    small.dot(x, 7, accent);
  }
}

export function strafe({ panel, plate, line, box, small }: Plate) {
  for (const side of [-1, 1]) {
    const x = 26.5 + side * 0.5;
    const wing = (delta: number) => x + side * delta;
    panel(steel, x, 12, wing(22), 16, wing(23), 20, wing(2), 26);
    panel(iron, x, 14, wing(22), 16, wing(15), 20, wing(4), 21);
    line(wing(22), 20, wing(2), 26, light);
    line(wing(17), 16, wing(18), 21, accent);
    line(wing(18), 16, wing(19), 21, brass);
    panel(steel, wing(5), 11, wing(10), 5, wing(11), 7, wing(8), 15);
    line(wing(10), 5, wing(10), 8, accent);
    const jet = wing(7);
    plate(jet - 3, 10, 7, 14, iron, rim, dark);
    box(jet - 1, 6, 3, 5, glass);
    box(jet, 4, 1, 7, lens);
    box(jet - 2, 19, 5, 3, black);
    box(jet - 1, 20, 3, 1, lens);
    plate(wing(12) - 2, 17, 5, 9, iron, rim, dark, 1);
    for (const y of [26, 33, 40]) {
      box(wing(12) - 1, y, 3, 4, accent);
      box(wing(12), y, 1, 3, white);
    }
    for (const y of [8, 10, 12]) {
      small.box(8 + side * 4 - 1, y, 2, 1, accent);
      small.box(8 + side * 4 - 1, y + 1, 2, 1, '');
    }
  }
  panel(iron, 23, 10, 30, 10, 31, 20, 28, 31, 25, 31, 22, 20);
  panel(steel, 24, 11, 26, 11, 26, 28, 23, 20);
  box(24, 12, 6, 3, accent);
  box(25, 17, 4, 6, dark);
  box(25, 29, 4, 2, lens);
  small.box(7, 4, 2, 4, iron);
  small.box(7, 7, 2, 1, steel);
  small.box(7, 8, 2, 1, lens);
}

export function beam({ panel, box, plate, line, small }: Plate) {
  panel(steel, 4, 10, 16, 6, 41, 6, 50, 10, 45, 13, 10, 13);
  line(15, 6, 41, 6, rim);
  box(9, 10, 36, 3, iron);
  plate(15, 8, 24, 8, iron, rim, dark);
  for (const x of [10, 14, 39, 43]) box(x, 10, 2, 2, accent);
  box(20, 13, 14, 4, glass);
  box(22, 14, 10, 3, lens);
  panel(glass, 21, 17, 32, 17, 33, 34, 47, 39, 34, 42, 19, 42, 5, 39, 20, 34);
  panel(accent, 23, 15, 30, 15, 31, 34, 40, 38, 13, 38, 22, 34);
  panel(light, 26, 15, 27, 15, 29, 35, 34, 37, 19, 37, 24, 35);
  box(21, 39, 12, 1, lens);
  for (const side of [-1, 1]) {
    const x = side === 1 ? 27 : 26;
    line(x + side * 7, 33, x + side * 14, 26, accent);
    line(x + side * 10, 34, x + side * 20, 32, lens);
    box(x + side * 17, 21, 2, 2, blaze);
    box(x + side * 8, 24, 1, 5, light);
  }
  small.box(6, 4, 4, 6, accent);
  small.box(7, 4, 2, 7, light);
  for (const x of [2, 13]) small.dot(x, 6, blaze);
}

export function barrage(pen: Plate, walking: boolean) {
  const { box, line, panel, small } = pen;
  for (let i = 0; i < 3; i++) {
    const x = 11 + i * 16;
    const y = walking ? 34 - i * 6 : i === 1 ? 42 : 33;
    burst(pen, x, y, 8);
    const tip = Math.max(6, y - 21);
    box(x - 1, tip, 3, y - 12 - tip, accent);
    box(x, tip + 1, 1, y - 13 - tip, white);
    box(x - 1, tip - 3, 3, 3, steel);
    if (tip > 10) box(x, tip - 7, 1, 4, rim);
    line(x - 5, tip + 2, x - 5, tip + 5, brass);
    // Centre the hot core on the impact, keeping clear sky between each descending shell.
    const column = Math.floor((x - 3) / 3);
    const impact = Math.floor((y - 3) / 3);
    const head = Math.floor((tip - 3) / 3);
    small.box(column - 1, 0, 3, impact - 2, '');
    small.box(column, head - 1, 1, impact - head - 2, accent);
    small.dot(column, head - 1, steel);
    small.dot(column, impact - 2, blaze);
    small.dot(column, impact - 1, white);
    small.box(column - 1, impact, 3, 1, flame);
  }
  if (walking) {
    panel(accent, 6, 39, 39, 39, 39, 35, 48, 40, 39, 45, 39, 42, 6, 42);
    box(12, 39, 26, 1, white);
    small.box(1, 11, 15, 3, '');
    small.box(1, 12, 15, 1, accent);
    small.box(12, 11, 2, 3, accent);
    small.box(2, 12, 4, 1, white);
  } else {
    for (const x of [18, 34]) {
      box(x - 1, 4, 3, 6, accent);
      box(x, 10, 1, 7, steel);
    }
    for (const x of [5, 10]) {
      small.box(x - 1, 0, 3, 5, '');
      small.box(x, 0, 1, 3, accent);
      small.dot(x, 3, steel);
    }
  }
}

export function railcannon(pen: Plate) {
  const { box, circle, line, small } = pen;
  circle(26, 25, 17, accent);
  circle(26, 25, 15, dark);
  circle(26, 25, 12, '');
  for (const x of [4, 37]) {
    box(x, 24, 12, 3, accent);
    box(x + 2, 24, 8, 1, white);
  }
  box(22, 7, 9, 7, '');
  box(25, 4, 3, 26, white);
  for (const x of [22, 29]) {
    box(x, 4, 2, 15, blaze);
    box(x, 17, 2, 8, accent);
    line(x, 22, 26, 30, flame);
  }
  burst(pen, 26, 35, 10);
  box(25, 39, 3, 6, accent);
  small.box(6, 0, 4, 6, blaze);
  small.box(7, 0, 2, 8, white);
  for (const x of [0, 11]) small.box(x, 7, 5, 1, accent);
  small.box(7, 12, 2, 2, accent);
}

export function kinetic(pen: Plate) {
  const { panel, line, box, small } = pen;
  for (const x of [4, 17, 30]) {
    panel(steel, x, 30, x + 12, 5, x + 18, 5, x + 6, 30, x, 34);
    panel(accent, x, 30, x + 8, 14, x + 12, 14, x + 4, 30, x, 34);
    line(x + 3, 26, x + 12, 8, white);
    line(x + 6, 30, x + 12, 18, brass);
    box(x + 10, 11, 4, 2, iron);
  }
  burst(pen, 22, 41, 10);
  small.box(0, 0, 16, 10, '');
  for (const x of [0, 5, 9]) {
    small.line(x + 5, 0, x, 10, accent);
    small.line(x + 6, 0, x + 1, 10, white);
    small.box(x + 5, 0, 2, 1, steel);
    small.box(x + 5, 1, 2, 1, rim);
  }
}
