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

// The carry handle and round belt drum identify the Gatling even before the three barrel bands.
export function gatling({ plate, box, circle, line, panel, small }: Plate) {
  panel(iron, 10, 19, 13, 10, 15, 8, 23, 8, 29, 17, 26, 17, 22, 11, 16, 11, 14, 19);
  line(13, 10, 23, 10, steel);
  line(15, 8, 22, 8, rim);
  plate(3, 17, 6, 15, iron, steel, dark);
  box(6, 21, 2, 8, black);
  plate(8, 15, 22, 13, iron, rim, dark);
  box(10, 17, 10, 2, accent);
  box(11, 20, 12, 1, dark);
  box(10, 16, 5, 1, white);
  box(11, 20, 2, 1, steel);
  for (const x of [19, 22, 25]) box(x, 18, 1, 3, steel);
  for (const y of [16, 20, 24]) {
    box(27, y, 23, 3, dark);
    box(27, y, 23, 1, rim);
    box(27, y + 1, 23, 1, steel);
    box(46, y, 5, 1, light);
  }
  for (const x of [26, 36, 44]) {
    plate(x, 14, 4, 15, iron, steel, dark, 1);
    box(x + 1, 16, 2, 3, accent);
  }
  circle(17, 30, 10, black);
  circle(17, 30, 9, steel);
  circle(17, 31, 8, dark);
  circle(17, 31, 6, iron);
  circle(17, 31, 5, dark);
  for (const [x, y] of [
    [14, 24],
    [20, 24],
    [10, 30],
    [22, 30],
    [14, 36],
    [20, 36],
  ] as const)
    box(x, y, 2, 2, accent);
  circle(17, 31, 3, black);
  circle(17, 31, 2, rim);
  box(16, 30, 2, 1, white);
  small.box(4, 2, 3, 2, dark);
  small.box(3, 2, 1, 2, steel);
  small.box(7, 2, 1, 2, steel);
  small.box(2, 5, 6, 1, iron);
  small.circle(4, 9, 3, steel);
  small.circle(4, 9, 2, iron);
  small.circle(4, 9, 1, dark);
  small.dot(4, 9, white);
  for (const y of [7, 11]) small.dot(4, y, accent);
  small.box(8, 4, 8, 5, '');
  for (const y of [5, 7]) {
    small.box(8, y, 8, 1, rim);
    small.dot(15, y, light);
  }
  small.box(8, 6, 8, 1, dark);
  for (const x of [8, 11, 14]) {
    small.box(x, 4, 1, 5, iron);
    small.dot(x, 4, accent);
  }
}

// Both launchers retain their inventory furniture. The pressure dial and pilot flame belong to
// the first, the ladder sight and three visible rounds in the six-round cylinder to the second.
function stock({ panel, box, plate, line, small }: Plate) {
  panel(iron, 4, 24, 17, 25, 15, 29, 8, 28, 7, 34, 4, 34);
  plate(3, 23, 5, 14, iron, rim, dark, 1);
  line(8, 25, 15, 25, rim);
  line(7, 34, 15, 30, steel);
  panel(steel, 14, 30, 21, 30, 17, 42, 11, 42);
  panel(dark, 15, 31, 20, 31, 16, 42, 13, 42);
  for (const y of [34, 37, 40]) box(16 - Math.floor((y - 34) / 3), y, 3, 1, iron);
  plate(12, 22, 16, 11, iron, rim, dark);
  box(14, 25, 10, 5, black);
  for (const x of [15, 18, 21]) box(x, 26, 2, 2, accent);
  small.box(1, 8, 2, 1, iron);
  small.line(0, 10, 3, 9, steel);
  small.box(4, 9, 1, 3, iron);
}

export function flamer(pen: Plate) {
  const { plate, box, circle, line, panel, dot, small } = pen;
  stock(pen);
  plate(19, 31, 17, 10, brass, accent, ochre);
  box(21, 34, 12, 2, flame);
  for (const x of [22, 30]) plate(x, 30, 4, 12, iron, rim, dark, 1);
  plate(23, 21, 15, 11, iron, rim, dark);
  for (const x of [25, 29, 33]) {
    box(x, 25, 2, 3, black);
    box(x, 28, 2, 1, steel);
  }
  box(18, 20, 20, 2, accent);
  box(25, 20, 8, 1, white);
  circle(20, 20, 5, black);
  circle(20, 20, 4, ochre);
  circle(20, 19, 3, white);
  line(20, 20, 22, 18, ember);
  dot(18, 18, rim);
  plate(36, 22, 6, 8, brass, flame, ochre, 1);
  panel(steel, 40, 21, 43, 20, 43, 31, 40, 30);
  panel(
    ember,
    43,
    29,
    42,
    23,
    38,
    20,
    32,
    18,
    28,
    14,
    27,
    7,
    32,
    12,
    35,
    12,
    38,
    5,
    44,
    9,
    46,
    16,
    49,
    12,
    50,
    22,
    48,
    27,
  );
  panel(blaze, 43, 28, 43, 23, 37, 18, 32, 16, 30, 12, 37, 15, 39, 8, 43, 11, 46, 20, 49, 17, 48, 24);
  panel(flame, 43, 27, 44, 23, 38, 18, 41, 19, 41, 13, 45, 18, 47, 23);
  panel(white, 43, 26, 43, 23, 45, 20, 46, 24);
  dot(33, 7, blaze);
  box(46, 6, 2, 2, accent);
  small.circle(5, 5, 2, ochre);
  small.circle(5, 5, 1, white);
  small.dot(6, 4, ember);
  small.box(7, 6, 5, 1, accent);
  small.box(7, 7, 5, 2, iron);
  for (const x of [8, 10]) small.dot(x, 7, black);
  small.box(7, 10, 3, 2, brass);
  small.box(7, 10, 3, 1, flame);
}

export function lobber(pen: Plate) {
  const { plate, box, panel, line, circle } = pen;
  stock(pen);
  plate(29, 22, 17, 11, iron, rim, dark);
  box(41, 24, 7, 6, steel);
  for (const x of [33, 36, 39]) box(x, 24, 1, 7, black);
  plate(43, 20, 7, 14, iron, light, dark);
  box(44, 22, 2, 9, accent);
  for (const y of [23, 26, 29]) box(47, y, 2, 2, black);
  plate(33, 31, 6, 10, iron, steel, dark, 1);
  plate(19, 18, 14, 21, iron, rim, dark);
  box(21, 20, 10, 17, black);
  for (const y of [21, 27, 33]) {
    plate(21, y, 10, 4, brass, accent, ochre, 1);
    box(23, y + 1, 3, 1, white);
  }
  box(23, 14, 6, 5, steel);
  box(24, 15, 4, 3, black);
  line(23, 14, 28, 14, accent);
  panel(ochre, 4, 15, 8, 10, 15, 6, 22, 5, 22, 6, 14, 8, 8, 12);
  for (const [x, y] of [
    [10, 10],
    [15, 7],
    [21, 6],
    [27, 6],
  ] as const)
    box(x, y, 3, 2, accent);
  circle(37, 9, 4, dark);
  panel(brass, 32, 9, 35, 5, 41, 8, 42, 11, 40, 13);
  line(35, 5, 40, 8, white);
  line(36, 6, 34, 9, accent);
  box(41, 10, 2, 2, blaze);
  for (const y of [6, 8, 10]) {
    pen.small.box(6, y, 4, 1, accent);
    pen.small.box(6, y + 1, 4, 1, iron);
  }
  pen.small.box(14, 6, 1, 4, steel);
  pen.small.box(13, 6, 1, 4, accent);
  pen.small.box(7, 3, 2, 1, accent);
  pen.small.box(7, 4, 2, 1, dark);
}

export function boost({ plate, box, panel, line, small }: Plate) {
  plate(14, 8, 26, 20, iron, rim, dark);
  plate(18, 4, 18, 30, iron, light, dark, 3);
  plate(20, 7, 14, 22, dark, steel, black);
  for (const y of [10, 17]) {
    panel(accent, 22, y + 4, 26, y, 27, y, 31, y + 4, 31, y + 6, 27, y + 3, 26, y + 3, 22, y + 6);
    line(24, y + 2, 27, y, light);
  }
  box(24, 26, 6, 1, steel);
  small.box(5, 2, 6, 6, dark);
  small.box(5, 8, 6, 1, steel);
  for (const y of [2, 5]) {
    small.box(7, y, 2, 1, accent);
    small.dot(6, y + 1, accent);
    small.dot(9, y + 1, accent);
  }
  for (const x of [10, 43]) {
    plate(x - 5, 7, 11, 22, steel, light, iron, 3);
    box(x - 4, 12, 9, 4, accent);
    box(x - 3, 10, 2, 14, light);
    box(x + 2, 11, 2, 13, iron);
    box(x - 4, 20, 9, 2, dark);
    for (const y of [16, 18]) box(x, y, 4, 1, iron);
    plate(x - 6, 23, 13, 6, iron, rim, dark);
    panel(steel, x - 4, 29, x + 4, 29, x + 5, 32, x - 5, 32);
    box(x - 4, 31, 9, 2, accent);
    panel(glass, x - 4, 33, x + 4, 33, x, 44);
    panel(accent, x - 3, 33, x + 3, 33, x, 41);
    panel(light, x - 1, 33, x + 1, 33, x, 38);
    line(x - 5, 34, x - 5, 36, lens);
  }
  for (const x of [2, 13]) {
    small.box(x - 1, 3, 3, 1, accent);
    small.box(x - 1, 4, 3, 3, steel);
    small.box(x - 1, 4, 1, 3, light);
    small.box(x - 1, 7, 3, 1, iron);
    small.box(x - 1, 8, 3, 1, rim);
    small.box(x - 1, 9, 3, 2, accent);
    small.box(x, 10, 1, 2, light);
  }
}

// The equipped pack has four refill lamps in a square and a brass hose fitting below its side vents.
export function pack({ plate, box, small }: Plate) {
  plate(16, 4, 22, 9, iron, rim, dark);
  box(19, 7, 16, 4, black);
  plate(8, 10, 38, 34, iron, rim, dark, 4);
  plate(9, 10, 36, 7, steel, light, iron);
  for (const x of [6, 42]) {
    plate(x, 15, 6, 24, iron, steel, dark, 1);
    for (const y of [19, 22, 28, 31]) {
      box(x + 1, y, 4, 1, rim);
      box(x + 1, y + 1, 4, 1, black);
    }
    box(x + 1, 35, 4, 2, brass);
    box(x + 1, 35, 2, 1, flame);
  }
  box(18, 12, 18, 3, dark);
  box(20, 13, 14, 2, iron);
  box(16, 40, 22, 1, steel);
  for (const x of [13, 28])
    for (const y of [17, 28]) {
      plate(x, y, 13, 11, dark, steel, black, 1);
      box(x + 2, y + 3, 9, 5, black);
      box(x + 3, y + 4, 7, 4, glass);
      box(x + 3, y + 4, 7, 3, accent);
      box(x + 3, y + 4, 3, 1, light);
    }
  small.box(5, 1, 6, 1, dark);
  small.box(4, 4, 8, 8, black);
  for (const x of [4, 8])
    for (const y of [4, 8]) {
      small.box(x, y, 4, 1, steel);
      small.box(x, y + 1, 4, 2, dark);
      small.box(x + 1, y + 1, 2, 2, accent);
    }
  small.box(7, 4, 2, 8, dark);
  small.box(4, 7, 8, 1, black);
}

export function crate({ plate, box, line, small }: Plate) {
  plate(6, 13, 42, 26, iron, steel, dark, 3);
  plate(4, 9, 46, 10, steel, light, iron, 3);
  box(6, 14, 42, 3, accent);
  for (const x of [9, 38]) {
    plate(x, 8, 7, 32, steel, rim, dark);
    plate(x - 1, 15, 9, 8, dark, light, black);
    box(x + 1, 17, 5, 4, brass);
    box(x + 1, 17, 3, 4, flame);
    line(x + 1, 31, x + 4, 29, dark);
    line(x + 1, 35, x + 4, 33, dark);
  }
  plate(16, 17, 22, 21, dark, steel, black);
  box(25, 19, 4, 16, accent);
  box(19, 25, 16, 4, accent);
  box(25, 19, 4, 1, light);
  box(19, 25, 6, 1, light);
  box(19, 11, 16, 3, black);
  box(22, 12, 10, 2, steel);
  small.box(4, 5, 8, 7, dark);
  small.box(6, 3, 4, 1, iron);
  for (const x of [2, 12]) small.box(x, 5, 2, 1, flame);
  small.box(2, 11, 12, 1, iron);
  small.box(7, 5, 2, 6, accent);
  small.box(5, 7, 6, 2, accent);
}
